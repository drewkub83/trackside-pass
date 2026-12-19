package com.tracksidepass.app;

import android.media.AudioFormat;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMuxer;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.List;

/**
 * The season video's sound (Dec 18 2026), like SlideSound in the iPhone app: while a card shows a piece of one of the person's clips, that piece's own sound plays.
 * The clips' sound is decoded and mixed first into one stereo 44.1 kHz soundtrack for the whole video (fading in, and out while the next card pushes in; the last one fades
 * out at the end; cards without a clip are silent), then encoded to AAC before the pictures are drawn. SlideshowExport writes it next to the pictures, interleaved.
 * Any failure here only means a silent video, never a failed one.
 */
final class SlideSound {
    static final int RATE = 44100;

    /** The encoded soundtrack: its format for the muxer and its AAC packets in order. */
    static final class Track {
        MediaFormat format; final List<byte[]> data = new ArrayList<>(); final List<Long> pts = new ArrayList<>(); final List<Integer> flags = new ArrayList<>();
        int track = -1, next = 0;
        /** Writes the packets up to `untilUs` (all of them with Long.MAX_VALUE). */
        void writeUntil(MediaMuxer mux, long untilUs) {
            MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
            while (track >= 0 && next < data.size() && pts.get(next) <= untilUs) {
                byte[] d = data.get(next); bi.set(0, d.length, pts.get(next), flags.get(next));
                mux.writeSampleData(track, ByteBuffer.wrap(d), bi); next++;
            }
        }
    }

    /** Interleaved stereo samples for the whole video, or null when no card's clip has any sound. */
    static float[] build(String[] paths, double[] starts, double[] seconds, double total, double tr) {
        int frames = Math.max(1, (int) Math.round(total * RATE));
        float[] mix = new float[frames * 2]; boolean any = false;
        double[] start = new double[seconds.length]; double acc = 0; for (int i = 0; i < seconds.length; i++) { start[i] = acc; acc += seconds[i]; }
        for (int i = 0; i < Math.min(paths.length, seconds.length); i++) {
            if (paths[i] == null) continue;
            double from = Math.max(0, starts[i]), dur = seconds[i]; boolean last = i == seconds.length - 1;
            float[][] src; int sr;
            try { Object[] r = decode(paths[i], from, dur); if (r == null) continue; src = (float[][]) r[0]; sr = (Integer) r[1]; } catch (Exception e) { continue; }
            int base = (int) Math.round(start[i] * RATE), len = Math.min((int) Math.round(dur * RATE), frames - base);
            double fin = (i == 0 ? 0.05 : 0.25) * RATE, fout = (last ? 0.8 : Math.max(0.25, tr)) * RATE;
            for (int f = 0; f < len; f++) {   // resample to 44.1 kHz by linear interpolation
                double s = f * (double) sr / RATE; int k = (int) s; if (k + 1 >= src[0].length) break; double u = s - k;
                float l = (float) (src[0][k] * (1 - u) + src[0][k + 1] * u), rr = (float) (src[1][k] * (1 - u) + src[1][k + 1] * u);
                float g = (float) (Math.min(1, f / fin) * Math.min(1, (len - f) / fout));
                mix[(base + f) * 2] += l * g; mix[(base + f) * 2 + 1] += rr * g;
                if (l != 0 || rr != 0) any = true;
            }
        }
        if (!any) return null;
        for (int k = 0; k < mix.length; k++) mix[k] = Math.max(-1f, Math.min(1f, mix[k]));
        return mix;
    }

    /** The clip's sound from `from` for `dur` seconds as left and right channels at the clip's own rate (index 0 = `from`), or null without a sound track. */
    private static Object[] decode(String path, double from, double dur) throws Exception {
        MediaExtractor ex = new MediaExtractor(); MediaCodec dec = null;
        try {
            ex.setDataSource(path);
            int t = -1; MediaFormat inF = null;
            for (int k = 0; k < ex.getTrackCount(); k++) { MediaFormat f = ex.getTrackFormat(k); String m = f.getString(MediaFormat.KEY_MIME); if (m != null && m.startsWith("audio/")) { t = k; inF = f; break; } }
            if (t < 0) return null;
            ex.selectTrack(t); ex.seekTo((long) (from * 1e6), MediaExtractor.SEEK_TO_PREVIOUS_SYNC);
            dec = MediaCodec.createDecoderByType(inF.getString(MediaFormat.KEY_MIME)); dec.configure(inF, null, null, 0); dec.start();
            int sr = inF.getInteger(MediaFormat.KEY_SAMPLE_RATE), ch = inF.getInteger(MediaFormat.KEY_CHANNEL_COUNT); boolean flt = false;
            float[][] out = new float[2][(int) Math.ceil(dur * sr) + 2];
            long endUs = (long) ((from + dur) * 1e6); boolean inDone = false; int idle = 0; MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
            while (true) {
                if (!inDone) {
                    int ii = dec.dequeueInputBuffer(10_000);
                    if (ii >= 0) {
                        ByteBuffer b = dec.getInputBuffer(ii); int n = b == null ? -1 : ex.readSampleData(b, 0);
                        if (n < 0 || ex.getSampleTime() > endUs) { dec.queueInputBuffer(ii, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM); inDone = true; }
                        else { dec.queueInputBuffer(ii, 0, n, ex.getSampleTime(), 0); ex.advance(); }
                    }
                }
                int oi = dec.dequeueOutputBuffer(bi, 10_000);
                if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat of = dec.getOutputFormat(); sr = of.getInteger(MediaFormat.KEY_SAMPLE_RATE); ch = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    flt = of.containsKey(MediaFormat.KEY_PCM_ENCODING) && of.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT;
                    float[][] o2 = new float[2][(int) Math.ceil(dur * sr) + 2]; out = o2;   // nothing has been decoded yet
                    continue;
                }
                if (oi < 0) { if (inDone && oi == MediaCodec.INFO_TRY_AGAIN_LATER && ++idle > 300) break; continue; }   // never wait more than about 3 s for a decoder that stalls
                ByteBuffer ob = dec.getOutputBuffer(oi);
                if (ob != null && bi.size > 0) {
                    ob.position(bi.offset); ob.limit(bi.offset + bi.size); ob.order(ByteOrder.nativeOrder());
                    int bytesPer = flt ? 4 : 2, nf = bi.size / (bytesPer * ch);
                    long idx0 = Math.round((bi.presentationTimeUs / 1e6 - from) * sr);
                    for (int j = 0; j < nf; j++) {
                        float l, r;
                        if (flt) { l = ob.getFloat(); r = ch > 1 ? ob.getFloat() : l; for (int c = 2; c < ch; c++) ob.getFloat(); }
                        else { l = ob.getShort() / 32768f; r = ch > 1 ? ob.getShort() / 32768f : l; for (int c = 2; c < ch; c++) ob.getShort(); }
                        long ix = idx0 + j; if (ix >= 0 && ix < out[0].length) { out[0][(int) ix] = l; out[1][(int) ix] = r; }
                    }
                }
                boolean eos = (bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;
                dec.releaseOutputBuffer(oi, false);
                if (eos || bi.presentationTimeUs > endUs) break;
            }
            return new Object[]{out, sr};
        } finally {
            try { if (dec != null) { dec.stop(); dec.release(); } } catch (Exception ignored) {}
            ex.release();
        }
    }

    /** Encodes the soundtrack to AAC (stereo, 44.1 kHz, 160 kbps). */
    static Track encode(float[] mix) throws Exception {
        MediaFormat f = MediaFormat.createAudioFormat(MediaFormat.MIMETYPE_AUDIO_AAC, RATE, 2);
        f.setInteger(MediaFormat.KEY_AAC_PROFILE, MediaCodecInfo.CodecProfileLevel.AACObjectLC);
        f.setInteger(MediaFormat.KEY_BIT_RATE, 160_000); f.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, 16384);
        MediaCodec enc = MediaCodec.createEncoderByType(MediaFormat.MIMETYPE_AUDIO_AAC);
        Track tk = new Track();
        try {
            enc.configure(f, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE); enc.start();
            int frames = mix.length / 2, pos = 0, idle = 0; boolean inDone = false; MediaCodec.BufferInfo bi = new MediaCodec.BufferInfo();
            while (true) {
                if (!inDone) {
                    int ii = enc.dequeueInputBuffer(10_000);
                    if (ii >= 0) {
                        ByteBuffer b = enc.getInputBuffer(ii);
                        if (pos >= frames || b == null) { enc.queueInputBuffer(ii, 0, 0, (long) (pos * 1e6 / RATE), MediaCodec.BUFFER_FLAG_END_OF_STREAM); inDone = true; }
                        else {
                            b.clear(); b.order(ByteOrder.LITTLE_ENDIAN);
                            int n = Math.min(frames - pos, b.capacity() / 4);
                            for (int j = 0; j < n; j++) { b.putShort((short) Math.round(mix[(pos + j) * 2] * 32767)); b.putShort((short) Math.round(mix[(pos + j) * 2 + 1] * 32767)); }
                            enc.queueInputBuffer(ii, 0, n * 4, (long) (pos * 1e6 / RATE), 0); pos += n;
                        }
                    }
                }
                int oi = enc.dequeueOutputBuffer(bi, 10_000);
                if (oi == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { tk.format = enc.getOutputFormat(); continue; }
                if (oi < 0) { if (inDone && oi == MediaCodec.INFO_TRY_AGAIN_LATER && ++idle > 300) break; continue; }
                ByteBuffer ob = enc.getOutputBuffer(oi);
                boolean cfg = (bi.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0;
                if (!cfg && ob != null && bi.size > 0) { byte[] d = new byte[bi.size]; ob.position(bi.offset); ob.get(d, 0, bi.size); tk.data.add(d); tk.pts.add(bi.presentationTimeUs); tk.flags.add(bi.flags & ~MediaCodec.BUFFER_FLAG_END_OF_STREAM); }
                boolean eos = (bi.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0;
                enc.releaseOutputBuffer(oi, false);
                if (eos) break;
            }
        } finally { try { enc.stop(); } catch (Exception ignored) {} enc.release(); }
        return tk.format != null && !tk.data.isEmpty() ? tk : null;
    }
}
