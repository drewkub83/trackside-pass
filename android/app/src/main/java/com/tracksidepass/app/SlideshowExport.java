package com.tracksidepass.app;

import android.graphics.Bitmap;
import android.media.MediaCodec;
import android.media.MediaCodecInfo;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.media.MediaMuxer;
import android.opengl.EGL14;
import android.opengl.EGLConfig;
import android.opengl.EGLContext;
import android.opengl.EGLDisplay;
import android.opengl.EGLExt;
import android.opengl.EGLSurface;
import android.opengl.GLES20;
import android.opengl.GLUtils;
import android.view.Surface;

import java.io.File;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.List;

/**
 * The season video (Dec 1 2026): the web page's Story-size season cards (opaque 1080x1920 PNGs) one after another, each with a slow zoom, pushed aside by the next.
 * The same animation as rlSeasonVideo in js/racelog.js (which records it in real time) and SlideshowExport in the iPhone app. Every frame is drawn with OpenGL straight into
 * the hardware H.264 encoder's input surface with an exact presentation time, so the video is written as fast as the phone can encode it, not in real time.
 */
final class SlideshowExport {
    interface Progress { void on(double p); }

    private static final String VS = "attribute vec2 aPos; attribute vec2 aTex; uniform float uS; uniform float uTx; uniform float uX; uniform float uY; varying vec2 vTex;"
            + "void main(){ gl_Position = vec4(aPos.x * uS * uX + uTx, aPos.y * uS * uY, 0.0, 1.0); vTex = aTex; }";
    private static final String FS = "precision mediump float; varying vec2 vTex; uniform sampler2D uTexture; uniform float uA;"
            + "void main(){ vec4 c = texture2D(uTexture, vTex); gl_FragColor = vec4(c.rgb * uA, c.a * uA); }";

    private static double ease(double u) { return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; }

    private static int compile(int type, String src) {
        int sh = GLES20.glCreateShader(type); GLES20.glShaderSource(sh, src); GLES20.glCompileShader(sh);
        int[] ok = new int[1]; GLES20.glGetShaderiv(sh, GLES20.GL_COMPILE_STATUS, ok, 0);
        if (ok[0] == 0) { String log = GLES20.glGetShaderInfoLog(sh); GLES20.glDeleteShader(sh); throw new IllegalStateException("shader: " + log); }
        return sh;
    }

    static void export(List<Bitmap> cards, double[] seconds, String[] clipPaths, double[] clipStarts, double tr, double zoom, int W, int H, File out, Progress progress) throws Exception {
        final int fps = 30, n = cards.size();
        MediaFormat fmt = MediaFormat.createVideoFormat("video/avc", W, H);
        fmt.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatSurface);
        fmt.setInteger(MediaFormat.KEY_BIT_RATE, 8_000_000);
        fmt.setInteger(MediaFormat.KEY_FRAME_RATE, fps);
        fmt.setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1);
        MediaCodec enc = MediaCodec.createEncoderByType("video/avc");
        MediaMuxer mux = null; Surface surface = null; EGLDisplay dpy = EGL14.EGL_NO_DISPLAY; EGLContext ctx = EGL14.EGL_NO_CONTEXT; EGLSurface es = EGL14.EGL_NO_SURFACE;
        int[] tex = new int[n]; boolean texMade = false;
        MediaMetadataRetriever[] rets = new MediaMetadataRetriever[n]; int[] ctex = new int[n]; float[][] cfit = new float[n][2]; boolean[] cready = new boolean[n];
        try {
            enc.configure(fmt, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE);
            surface = enc.createInputSurface(); enc.start();
            if (out.exists()) out.delete();
            mux = new MediaMuxer(out.getAbsolutePath(), MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4);

            // EGL on the encoder's surface
            dpy = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY);
            int[] ver = new int[2]; if (!EGL14.eglInitialize(dpy, ver, 0, ver, 1)) throw new IllegalStateException("EGL init");
            int[] attr = {EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
                    EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, 0x3142 /* EGL_RECORDABLE_ANDROID */, 1, EGL14.EGL_NONE};
            EGLConfig[] cfgs = new EGLConfig[1]; int[] num = new int[1];
            if (!EGL14.eglChooseConfig(dpy, attr, 0, cfgs, 0, 1, num, 0) || num[0] < 1) throw new IllegalStateException("EGL config");
            ctx = EGL14.eglCreateContext(dpy, cfgs[0], EGL14.EGL_NO_CONTEXT, new int[]{EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE}, 0);
            es = EGL14.eglCreateWindowSurface(dpy, cfgs[0], surface, new int[]{EGL14.EGL_NONE}, 0);
            if (!EGL14.eglMakeCurrent(dpy, es, es, ctx)) throw new IllegalStateException("EGL current");

            int prog = GLES20.glCreateProgram();
            GLES20.glAttachShader(prog, compile(GLES20.GL_VERTEX_SHADER, VS)); GLES20.glAttachShader(prog, compile(GLES20.GL_FRAGMENT_SHADER, FS)); GLES20.glLinkProgram(prog);
            GLES20.glUseProgram(prog);
            int aPos = GLES20.glGetAttribLocation(prog, "aPos"), aTex = GLES20.glGetAttribLocation(prog, "aTex");
            int uX = GLES20.glGetUniformLocation(prog, "uX"), uY = GLES20.glGetUniformLocation(prog, "uY"), uS = GLES20.glGetUniformLocation(prog, "uS"), uTx = GLES20.glGetUniformLocation(prog, "uTx"), uA = GLES20.glGetUniformLocation(prog, "uA");
            // a full-screen quad; the bitmap's top row is texture v = 0, so the top vertices carry v = 0
            float[] quad = {-1f, -1f, 0f, 1f,   1f, -1f, 1f, 1f,   -1f, 1f, 0f, 0f,   1f, 1f, 1f, 0f};
            FloatBuffer vb = ByteBuffer.allocateDirect(quad.length * 4).order(ByteOrder.nativeOrder()).asFloatBuffer(); vb.put(quad).position(0);
            GLES20.glVertexAttribPointer(aPos, 2, GLES20.GL_FLOAT, false, 16, vb); GLES20.glEnableVertexAttribArray(aPos);
            vb.position(2); GLES20.glVertexAttribPointer(aTex, 2, GLES20.GL_FLOAT, false, 16, vb); GLES20.glEnableVertexAttribArray(aTex); vb.position(0);
            GLES20.glEnable(GLES20.GL_BLEND); GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA);   // the card bitmaps are premultiplied
            GLES20.glViewport(0, 0, W, H);

            GLES20.glGenTextures(n, tex, 0); texMade = true;
            for (int i = 0; i < n; i++) {
                Bitmap b = cards.get(i);
                if (b.getWidth() != W || b.getHeight() != H) b = Bitmap.createScaledBitmap(b, W, H, true);
                GLES20.glActiveTexture(GLES20.GL_TEXTURE0); GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex[i]);
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR); GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE); GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
                GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, b, 0);
            }

            // a card with a clip: one frame of the person's clip is fetched for every output frame, drawn first (filled into the frame), and the card goes over it
            double[] start = new double[n]; double total = 0; for (int i = 0; i < n; i++) { start[i] = total; total += seconds[i]; }
            // the clips' own sound (Dec 18 2026), mixed and encoded before any picture is drawn; a failure only means a silent video
            SlideSound.Track sound = null;
            if (clipPaths != null) { try { float[] mix = SlideSound.build(clipPaths, clipStarts, seconds, total, tr); if (mix != null) sound = SlideSound.encode(mix); } catch (Exception ignored) { sound = null; } }
            final int frames = Math.max(1, (int) Math.round(total * fps));
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo(); int[] track = {-1}; boolean[] started = {false};
            for (int f = 0; f < frames; f++) {
                double t = f / (double) fps; int i = n - 1; for (int k = 0; k < n; k++) { if (t < start[k] + seconds[k]) { i = k; break; } }
                double lt = t - start[i]; boolean last = i == n - 1;
                double tp = (!last && lt > seconds[i] - tr) ? ease((lt - (seconds[i] - tr)) / tr) : 0;
                double kb = 1 + zoom * Math.min(1, lt / seconds[i]), pop = (i == 0 && lt < 0.45) ? (1 - ease(lt / 0.45)) : 0;
                double alpha = (1 - tp * 0.65) * (i == 0 ? Math.min(1, 0.25 + lt / 0.3) : 1);
                GLES20.glClearColor(0f, 0f, 0f, 1f); GLES20.glClear(GLES20.GL_COLOR_BUFFER_BIT);
                for (int k = 0; k < i; k++) if (rets[k] != null) { try { rets[k].release(); } catch (Exception ignored) {} rets[k] = null; if (cready[k]) { GLES20.glDeleteTextures(1, ctex, k); cready[k] = false; } }
                float s0 = (float) (kb + pop * 0.07), tx0 = (float) (-tp * 0.76);
                clipFrame(i, lt, W, H, clipPaths, clipStarts, rets, ctex, cfit, cready, uX, uY, uS, uTx, uA, s0, tx0, (float) alpha);
                draw(tex[i], s0, tx0, (float) alpha, uS, uTx, uA);   // 0.38 of the width = 0.76 in clip space
                if (tp > 0) { float tx1 = (float) ((1 - tp) * 2); clipFrame(i + 1, 0, W, H, clipPaths, clipStarts, rets, ctex, cfit, cready, uX, uY, uS, uTx, uA, 1f, tx1, 1f); draw(tex[i + 1], 1f, tx1, 1f, uS, uTx, uA); }
                EGLExt.eglPresentationTimeANDROID(dpy, es, (long) (f * 1_000_000_000L / fps));
                EGL14.eglSwapBuffers(dpy, es);
                drain(enc, mux, info, track, started, false, sound);
                if (progress != null && f % 15 == 0) progress.on(f / (double) frames);
            }
            enc.signalEndOfInputStream();
            drain(enc, mux, info, track, started, true, sound);
            if (sound != null && started[0]) sound.writeUntil(mux, Long.MAX_VALUE);
        } finally {
            try { if (texMade) GLES20.glDeleteTextures(n, tex, 0); } catch (Exception ignored) {}
            try { for (int k = 0; k < n; k++) { if (rets[k] != null) rets[k].release(); } } catch (Exception ignored) {}
            try { if (dpy != EGL14.EGL_NO_DISPLAY) { EGL14.eglMakeCurrent(dpy, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT); if (es != EGL14.EGL_NO_SURFACE) EGL14.eglDestroySurface(dpy, es); if (ctx != EGL14.EGL_NO_CONTEXT) EGL14.eglDestroyContext(dpy, ctx); EGL14.eglTerminate(dpy); } } catch (Exception ignored) {}
            try { enc.stop(); } catch (Exception ignored) {}
            enc.release();
            if (surface != null) surface.release();
            try { if (mux != null) { mux.stop(); mux.release(); } } catch (Exception ignored) {}
        }
    }

    /** The person's clip under card i: the frame at (start + lt) seconds, filled into the frame like a background, drawn with the same zoom, push and fade as its card. */
    private static void clipFrame(int i, double lt, int W, int H, String[] paths, double[] starts, MediaMetadataRetriever[] rets, int[] ctex, float[][] cfit, boolean[] cready,
                                  int uX, int uY, int uS, int uTx, int uA, float scale, float tx, float alpha) {
        if (paths == null || i >= paths.length || paths[i] == null) return;
        try {
            if (rets[i] == null) { MediaMetadataRetriever r = new MediaMetadataRetriever(); r.setDataSource(paths[i]); rets[i] = r; }
            if (!cready[i]) {
                GLES20.glGenTextures(1, ctex, i); cready[i] = true; GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, ctex[i]);
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR); GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
                GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE); GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
            }
            long us = (long) ((starts[i] + Math.max(0, lt)) * 1_000_000.0);   // rotation is applied by the retriever
            // no bigger than filling the frame needs (a 4K frame in full is 33 MB): the box fits a 16:9 clip either way up at the output's height
            Bitmap fb = android.os.Build.VERSION.SDK_INT >= 27 ? rets[i].getScaledFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST, H * 16 / 9, H) : rets[i].getFrameAtTime(us, MediaMetadataRetriever.OPTION_CLOSEST);
            if (fb != null) {
                GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, ctex[i]); GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, fb, 0);
                float sc = Math.max(W / (float) fb.getWidth(), H / (float) fb.getHeight());
                cfit[i][0] = fb.getWidth() * sc / W; cfit[i][1] = fb.getHeight() * sc / H; fb.recycle();
            }
            if (cfit[i][0] > 0) { GLES20.glUniform1f(uX, cfit[i][0]); GLES20.glUniform1f(uY, cfit[i][1]); draw(ctex[i], scale, tx, alpha, uS, uTx, uA); GLES20.glUniform1f(uX, 1f); GLES20.glUniform1f(uY, 1f); }
        } catch (Exception e) { paths[i] = null; }   // a clip that cannot be read: this card just has no clip behind it
    }

    private static void draw(int tex, float scale, float tx, float alpha, int uS, int uTx, int uA) {
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, tex);
        GLES20.glUniform1f(uS, scale); GLES20.glUniform1f(uTx, tx); GLES20.glUniform1f(uA, alpha);
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
    }

    /** Moves whatever the encoder has finished into the MP4 file; at the end waits for the end-of-stream marker. */
    /** With sound, its track is added before the muxer starts and its packets are written up to half a second ahead of each picture, so the file stays interleaved. */
    private static void drain(MediaCodec enc, MediaMuxer mux, MediaCodec.BufferInfo info, int[] track, boolean[] started, boolean eos, SlideSound.Track sound) {
        while (true) {
            int idx = enc.dequeueOutputBuffer(info, eos ? 10_000 : 0);
            if (idx == MediaCodec.INFO_TRY_AGAIN_LATER) { if (!eos) return; continue; }
            if (idx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) { track[0] = mux.addTrack(enc.getOutputFormat()); if (sound != null) sound.track = mux.addTrack(sound.format); mux.start(); started[0] = true; continue; }
            if (idx < 0) continue;
            ByteBuffer data = enc.getOutputBuffer(idx);
            if ((info.flags & MediaCodec.BUFFER_FLAG_CODEC_CONFIG) != 0) info.size = 0;
            if (info.size > 0 && started[0] && data != null) { data.position(info.offset); data.limit(info.offset + info.size); mux.writeSampleData(track[0], data, info); if (sound != null) sound.writeUntil(mux, info.presentationTimeUs + 500_000); }
            enc.releaseOutputBuffer(idx, false);
            if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) return;
        }
    }
}
