import Foundation
import AVFoundation
import CoreGraphics
import QuartzCore
import ImageIO

/// The Race Log's video card export, kept free of UIKit so it can also be run from a small test on a Mac:
/// the first `seconds` of the clip, filled into a width x height frame, with a transparent overlay image laid over every frame, written as an MP4.
enum VideoCardExport {
    struct Result { let url: URL; let bytes: Int; let seconds: Double }
    enum Failure: Error, CustomStringConvertible {
        case message(String)
        var description: String { if case .message(let m) = self { return m }; return "failed" }
    }

    static func export(source: URL, overlay: CGImage, seconds: Double, width W: CGFloat, height H: CGFloat, output: URL, progress: ((Float) -> Void)? = nil) async throws -> Result {
        let asset = AVURLAsset(url: source)
        guard let vt = try await asset.loadTracks(withMediaType: .video).first else { throw Failure.message("no video in that clip") }
        let total = CMTimeGetSeconds(try await asset.load(.duration))
        let secs = max(0.5, min(seconds, total))
        let range = CMTimeRange(start: .zero, duration: CMTime(seconds: secs, preferredTimescale: 600))
        let comp = AVMutableComposition()
        guard let cvt = comp.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid) else { throw Failure.message("could not build the video") }
        try cvt.insertTimeRange(range, of: vt, at: .zero)
        if let at = try await asset.loadTracks(withMediaType: .audio).first, let cat = comp.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid) {
            try? cat.insertTimeRange(range, of: at, at: .zero)
        }
        let natural = try await vt.load(.naturalSize), pt = try await vt.load(.preferredTransform)
        let r = CGRect(origin: .zero, size: natural).applying(pt), ow = abs(r.width), oh = abs(r.height)
        let sc = max(W / ow, H / oh)   // fill the frame, cropping the sides or the top and bottom
        let t = pt.concatenating(CGAffineTransform(translationX: -r.origin.x, y: -r.origin.y))
            .concatenating(CGAffineTransform(scaleX: sc, y: sc))
            .concatenating(CGAffineTransform(translationX: (W - ow * sc) / 2, y: (H - oh * sc) / 2))
        let li = AVMutableVideoCompositionLayerInstruction(assetTrack: cvt); li.setTransform(t, at: .zero)
        let ins = AVMutableVideoCompositionInstruction(); ins.timeRange = CMTimeRange(start: .zero, duration: comp.duration); ins.layerInstructions = [li]
        let vc = AVMutableVideoComposition(); vc.renderSize = CGSize(width: W, height: H); vc.frameDuration = CMTime(value: 1, timescale: 30); vc.instructions = [ins]
        let parent = CALayer(); parent.frame = CGRect(x: 0, y: 0, width: W, height: H)
        let videoLayer = CALayer(); videoLayer.frame = parent.frame
        let ov = CALayer(); ov.frame = parent.frame; ov.contents = overlay; ov.contentsGravity = .resize
        parent.addSublayer(videoLayer); parent.addSublayer(ov)
        vc.animationTool = AVVideoCompositionCoreAnimationTool(postProcessingAsVideoLayer: videoLayer, in: parent)
        try? FileManager.default.removeItem(at: output)
        guard let ex = AVAssetExportSession(asset: comp, presetName: AVAssetExportPresetHighestQuality) else { throw Failure.message("could not start the export") }
        ex.outputURL = output; ex.outputFileType = .mp4; ex.videoComposition = vc; ex.shouldOptimizeForNetworkUse = true
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now(), repeating: 0.15)
        timer.setEventHandler { progress?(ex.progress) }
        timer.resume()
        return try await withCheckedThrowingContinuation { cont in
            ex.exportAsynchronously {
                timer.cancel()
                if ex.status == .completed {
                    let bytes = (try? FileManager.default.attributesOfItem(atPath: output.path)[.size] as? Int) ?? 0
                    cont.resume(returning: Result(url: output, bytes: bytes, seconds: secs))
                } else { cont.resume(throwing: Failure.message("the export failed: \(ex.error?.localizedDescription ?? "unknown")")) }
            }
        }
    }
}

import CoreImage

/// The season video (Dec 1 2026): the web page's Story-size season cards (opaque 1080x1920 PNGs) one after another, each with a slow zoom, pushed aside by the next
/// (the same animation as `rlSeasonVideo` in js/racelog.js, which records it in real time; this writes the frames as fast as the phone can encode them).
/// Kept free of UIKit like VideoCardExport, so it can be run from a small test on a Mac. Each frame is composed on the GPU with Core Image and handed to AVAssetWriter.
/// A piece of one of the person's race clips that plays under a card (Dec 1 2026): `start` seconds into the file, for as long as the card is on screen.
struct SlideClip { let url: URL; let start: Double }

/// Reads one clip forward, frame by frame, and hands back the picture for a time in the card: filled into width x height (orientation applied, crop at the sides or top and bottom).
/// Sequential reading is much faster than asking for each frame by time. When the file ends the last frame is held.
final class ClipFrames {
    private let reader: AVAssetReader, out: AVAssetReaderTrackOutput, start: Double, W: CGFloat, H: CGFloat, orient: CGImagePropertyOrientation
    private var cur: CIImage?, pending: (CIImage, Double)?, ended = false
    init?(clip: SlideClip, need: Double, W: CGFloat, H: CGFloat) {
        let asset = AVURLAsset(url: clip.url)
        guard let track = asset.tracks(withMediaType: .video).first, let r = try? AVAssetReader(asset: asset) else { return nil }
        // Memory (Dec 4 2026: iOS killed the app on a real phone): never decode a 4K frame in full colour. Ask for 4:2:0 frames, scaled down to what filling the
        // output needs. naturalSize is before rotation, so compare with the turned size.
        let ns = track.naturalSize, turned = abs(track.preferredTransform.a) < 0.01 && abs(track.preferredTransform.d) < 0.01
        let fit = max(W / max(1, turned ? ns.height : ns.width), H / max(1, turned ? ns.width : ns.height))
        var want: [String: Any] = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_420YpCbCr8BiPlanarVideoRange]
        if fit < 1 { want[kCVPixelBufferWidthKey as String] = Int((ns.width * fit / 2).rounded()) * 2; want[kCVPixelBufferHeightKey as String] = Int((ns.height * fit / 2).rounded()) * 2 }
        let o = AVAssetReaderTrackOutput(track: track, outputSettings: want)
        o.alwaysCopiesSampleData = false
        guard r.canAdd(o) else { return nil }
        r.add(o); r.timeRange = CMTimeRange(start: CMTime(seconds: max(0, clip.start), preferredTimescale: 600), duration: CMTime(seconds: need + 1.0, preferredTimescale: 600))
        guard r.startReading() else { return nil }
        reader = r; out = o; start = max(0, clip.start); self.W = W; self.H = H
        let t = track.preferredTransform
        if abs(t.a) < 0.01 && abs(t.d) < 0.01 { orient = t.b > 0 ? .right : .left } else if t.a < 0 && t.d < 0 { orient = .down } else { orient = .up }
    }
    private func read() -> (CIImage, Double)? {
        guard let sb = out.copyNextSampleBuffer(), let pb = CMSampleBufferGetImageBuffer(sb) else { return nil }
        var im = CIImage(cvPixelBuffer: pb).oriented(orient)
        let e = im.extent, s = max(W / e.width, H / e.height)
        im = im.transformed(by: CGAffineTransform(translationX: -e.origin.x, y: -e.origin.y).concatenating(CGAffineTransform(scaleX: s, y: s)))
        let sz = CGSize(width: e.width * s, height: e.height * s)
        im = im.transformed(by: CGAffineTransform(translationX: (W - sz.width) / 2, y: (H - sz.height) / 2)).cropped(to: CGRect(x: 0, y: 0, width: W, height: H))
        return (im, CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sb)))
    }
    func frame(at lt: Double) -> CIImage? {
        let want = start + lt
        var more = true
        while !ended && more {
            autoreleasepool {   // a 60 or 120 fps clip is read several frames at a time
                if pending == nil { if let n = read() { pending = n } else { ended = true; more = false; return } }
                if let p = pending, p.1 <= want + 0.001 || cur == nil { cur = p.0; pending = nil } else { more = false }
            }
        }
        return cur
    }
    func cancel() { reader.cancelReading() }
}

/// The season video's sound (Dec 18 2026): while a card shows a piece of one of the person's clips, that piece's own sound plays.
/// Built first as one stereo 44.1 kHz float soundtrack for the whole video (about 8 MB for 25 s), then written next to the frames.
/// Each piece fades in, and fades out while the next card pushes in; the last one fades out at the end. Cards without a clip are silent.
enum SlideSound {
    static let rate = 44100.0
    /// Interleaved stereo samples for the whole video, or nil when no card's clip has any sound.
    static func build(clips: [SlideClip?], start: [Double], seconds: [Double], total: Double, transition TR: Double) -> [Float]? {
        let frames = max(1, Int((total * rate).rounded()))
        var mix = [Float](repeating: 0, count: frames * 2), any = false
        for i in 0..<min(clips.count, seconds.count) {
            guard let c = clips[i] else { continue }
            let asset = AVURLAsset(url: c.url)
            guard let track = asset.tracks(withMediaType: .audio).first, let r = try? AVAssetReader(asset: asset) else { continue }
            let o = AVAssetReaderAudioMixOutput(audioTracks: [track], audioSettings: [AVFormatIDKey: kAudioFormatLinearPCM, AVSampleRateKey: rate, AVNumberOfChannelsKey: 2,
                AVLinearPCMBitDepthKey: 32, AVLinearPCMIsFloatKey: true, AVLinearPCMIsNonInterleaved: false, AVLinearPCMIsBigEndianKey: false])
            guard r.canAdd(o) else { continue }
            r.add(o)
            let from = max(0, c.start), dur = seconds[i], last = i == seconds.count - 1
            r.timeRange = CMTimeRange(start: CMTime(seconds: from, preferredTimescale: 600), duration: CMTime(seconds: dur, preferredTimescale: 600))
            guard r.startReading() else { continue }
            let base = Int((start[i] * rate).rounded()), len = min(Int((dur * rate).rounded()), frames - base)
            let fin = (i == 0 ? 0.05 : 0.25) * rate, fout = (last ? 0.8 : max(0.25, TR)) * rate
            while let sb = o.copyNextSampleBuffer() {
                autoreleasepool {
                    guard let bb = CMSampleBufferGetDataBuffer(sb) else { return }
                    let bytes = CMBlockBufferGetDataLength(bb)
                    var buf = [Float](repeating: 0, count: bytes / 4)
                    _ = buf.withUnsafeMutableBytes { CMBlockBufferCopyDataBytes(bb, atOffset: 0, dataLength: bytes, destination: $0.baseAddress!) }
                    // the buffer's own time says where it lands (the first one can start a little before the piece)
                    let f0 = Int(((CMTimeGetSeconds(CMSampleBufferGetPresentationTimeStamp(sb)) - from) * rate).rounded())
                    for k in 0..<(buf.count / 2) {
                        let f = f0 + k; if f < 0 || f >= len { continue }
                        let g = Float(min(1, Double(f) / fin) * min(1, Double(len - f) / fout))
                        mix[(base + f) * 2] += buf[k * 2] * g; mix[(base + f) * 2 + 1] += buf[k * 2 + 1] * g
                        if buf[k * 2] != 0 || buf[k * 2 + 1] != 0 { any = true }
                    }
                }
            }
            r.cancelReading()
        }
        guard any else { return nil }
        for k in 0..<mix.count { mix[k] = max(-1, min(1, mix[k])) }
        return mix
    }
}

enum SlideshowExport {
    static func export(cards: [CGImage], seconds: [Double], clips: [SlideClip?] = [], transition TR: Double = 0.6, zoom: Double = 0.06, width: Int = 1080, height: Int = 1920, output: URL, progress: ((Double) -> Void)? = nil) throws -> VideoCardExport.Result {
        guard !cards.isEmpty, cards.count == seconds.count else { throw VideoCardExport.Failure.message("no cards to make a video from") }
        let W = CGFloat(width), H = CGFloat(height), FPS = 30.0, n = cards.count
        try? FileManager.default.removeItem(at: output)
        let writer = try AVAssetWriter(outputURL: output, fileType: .mp4)
        let settings: [String: Any] = [AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: width, AVVideoHeightKey: height,
            AVVideoCompressionPropertiesKey: [AVVideoAverageBitRateKey: 8_000_000, AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel, AVVideoExpectedSourceFrameRateKey: 30, AVVideoMaxKeyFrameIntervalKey: 30]]
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings); input.expectsMediaDataInRealTime = false
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: width, kCVPixelBufferHeightKey as String: height])
        guard writer.canAdd(input) else { throw VideoCardExport.Failure.message("could not set up the video") }
        writer.add(input)
        var start: [Double] = [], total = 0.0; for d in seconds { start.append(total); total += d }
        // the clips' own sound (Dec 18 2026), written as AAC next to the frames; no sound track at all when no clip has sound
        let sound = clips.isEmpty ? nil : SlideSound.build(clips: clips, start: start, seconds: seconds, total: total, transition: TR)
        let aFrames = (sound?.count ?? 0) / 2
        var ain: AVAssetWriterInput?, afmt: CMAudioFormatDescription?
        if sound != nil {
            let a = AVAssetWriterInput(mediaType: .audio, outputSettings: [AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: SlideSound.rate, AVNumberOfChannelsKey: 2, AVEncoderBitRateKey: 160_000])
            a.expectsMediaDataInRealTime = false
            var asbd = AudioStreamBasicDescription(mSampleRate: SlideSound.rate, mFormatID: kAudioFormatLinearPCM, mFormatFlags: kAudioFormatFlagIsFloat | kAudioFormatFlagIsPacked,
                mBytesPerPacket: 8, mFramesPerPacket: 1, mBytesPerFrame: 8, mChannelsPerFrame: 2, mBitsPerChannel: 32, mReserved: 0)
            if writer.canAdd(a), CMAudioFormatDescriptionCreate(allocator: kCFAllocatorDefault, asbd: &asbd, layoutSize: 0, layout: nil, magicCookieSize: 0, magicCookie: nil, extensions: nil, formatDescriptionOut: &afmt) == noErr {
                writer.add(a); ain = a
            }
        }
        var aPos = 0, aDone = false
        // hands the writer sound up to frame `limit`; without `wait` it stops when the writer wants pictures first (it interleaves the two).
        // Once every sample is in, the sound input is marked finished AT ONCE (Dec 20 2026): the writer keeps sound a little ahead of the
        // pictures, so in the last second it waits for sound that does not exist, and the picture input never became ready again
        // (the season video hung at 95% on a real iPhone).
        func pushSound(until limit: Int, wait: Bool) {
            guard let a = ain, let fmt = afmt, let snd = sound, !aDone else { return }
            defer { if aPos >= aFrames && !aDone { a.markAsFinished(); aDone = true } }
            let pushStart = Date()
            while aPos < min(limit, aFrames) {
                if !a.isReadyForMoreMediaData { if wait && writer.status == .writing && Date().timeIntervalSince(pushStart) < 15 { Thread.sleep(forTimeInterval: 0.002); continue } else { return } }
                let cnt = min(4096, aFrames - aPos), len = cnt * 8
                var block: CMBlockBuffer?, sb: CMSampleBuffer?
                guard CMBlockBufferCreateWithMemoryBlock(allocator: kCFAllocatorDefault, memoryBlock: nil, blockLength: len, blockAllocator: kCFAllocatorDefault, customBlockSource: nil,
                        offsetToData: 0, dataLength: len, flags: kCMBlockBufferAssureMemoryNowFlag, blockBufferOut: &block) == noErr, let bl = block else { return }
                snd.withUnsafeBytes { _ = CMBlockBufferReplaceDataBytes(with: $0.baseAddress! + aPos * 8, blockBuffer: bl, offsetIntoDestination: 0, dataLength: len) }
                guard CMAudioSampleBufferCreateReadyWithPacketDescriptions(allocator: kCFAllocatorDefault, dataBuffer: bl, formatDescription: fmt, sampleCount: cnt,
                        presentationTimeStamp: CMTime(value: Int64(aPos), timescale: Int32(SlideSound.rate)), packetDescriptions: nil, sampleBufferOut: &sb) == noErr, let s = sb else { return }
                a.append(s); aPos += cnt
            }
        }
        guard writer.startWriting() else { throw VideoCardExport.Failure.message("could not start writing: \(writer.error?.localizedDescription ?? "")") }
        writer.startSession(atSourceTime: .zero)
        let ctx = CIContext(options: [.cacheIntermediates: false]), cs = CGColorSpace(name: CGColorSpace.sRGB)!
        // every card is scaled to fill the frame (they are 1080x1920 already; this only guards against a different size)
        let imgs: [CIImage] = cards.map { cg in
            let im = CIImage(cgImage: cg), e = im.extent, s = max(W / e.width, H / e.height)
            return im.transformed(by: CGAffineTransform(translationX: -e.origin.x, y: -e.origin.y).concatenating(CGAffineTransform(scaleX: s, y: s)))
        }
        let black = CIImage(color: .black).cropped(to: CGRect(x: 0, y: 0, width: W, height: H))
        // a card with a clip: the clip frame underneath, the card (transparent where the clip should show) on top
        var readers: [Int: ClipFrames] = [:]
        func cardImage(_ i: Int, _ lt: Double) -> CIImage {
            guard i < clips.count, let c = clips[i] else { return imgs[i] }
            if readers[i] == nil, let r = ClipFrames(clip: c, need: seconds[i], W: W, H: H) { readers[i] = r }
            guard let bg = readers[i]?.frame(at: max(0, lt)) else { return imgs[i].composited(over: black) }
            return imgs[i].composited(over: bg)
        }
        let frames = max(1, Int((total * FPS).rounded()))
        func ease(_ u: Double) -> Double { u < 0.5 ? 2 * u * u : 1 - pow(-2 * u + 2, 2) / 2 }
        func layer(_ img: CIImage, scale: Double, tx: Double, alpha: Double) -> CIImage {
            var t = CGAffineTransform(translationX: -W / 2, y: -H / 2)
            t = t.concatenating(CGAffineTransform(scaleX: CGFloat(scale), y: CGFloat(scale)))
            t = t.concatenating(CGAffineTransform(translationX: W / 2 + CGFloat(tx), y: H / 2))
            var im = img.transformed(by: t)
            if alpha < 0.999 {   // the image is premultiplied: scale all four channels
                let a = CGFloat(alpha)
                im = im.applyingFilter("CIColorMatrix", parameters: ["inputRVector": CIVector(x: a, y: 0, z: 0, w: 0), "inputGVector": CIVector(x: 0, y: a, z: 0, w: 0), "inputBVector": CIVector(x: 0, y: 0, z: a, w: 0), "inputAVector": CIVector(x: 0, y: 0, z: 0, w: a)])
            }
            return im
        }
        for f in 0..<frames {
          try autoreleasepool {
            // the writer interleaves sound and pictures and says through isReadyForMoreMediaData which one it wants next: offer sound whenever it will take it
            pushSound(until: aFrames, wait: false)
            let waitStart = Date()
            while !input.isReadyForMoreMediaData {
                pushSound(until: aFrames, wait: false); Thread.sleep(forTimeInterval: 0.002)
                // never hang: a writer that will not take more pictures for 15 s has failed (the app then falls back to the web recorder)
                if writer.status != .writing || Date().timeIntervalSince(waitStart) > 15 { writer.cancelWriting(); throw VideoCardExport.Failure.message("the video writer stopped at frame \(f) of \(frames) (\(writer.error?.localizedDescription ?? "no more frames accepted"))") }
            }
            if writer.status == .failed { throw VideoCardExport.Failure.message("the video writer failed: \(writer.error?.localizedDescription ?? "")") }
            let t = Double(f) / FPS
            var i = n - 1; for k in 0..<n where t < start[k] + seconds[k] { i = k; break }
            let lt = t - start[i], last = i == n - 1
            let tp = (!last && lt > seconds[i] - TR) ? ease((lt - (seconds[i] - TR)) / TR) : 0
            let kb = 1 + zoom * min(1, lt / seconds[i]), pop = (i == 0 && lt < 0.45) ? (1 - ease(lt / 0.45)) : 0
            let alpha = (1 - tp * 0.65) * (i == 0 ? min(1, 0.25 + lt / 0.3) : 1)
            for k in readers.keys where k < i { readers[k]?.cancel(); readers[k] = nil }   // a card that has gone off screen no longer needs its clip
            var frame = layer(cardImage(i, lt), scale: kb + pop * 0.07, tx: -tp * Double(W) * 0.38, alpha: alpha).composited(over: black)
            if tp > 0 { frame = layer(cardImage(i + 1, 0), scale: 1, tx: (1 - tp) * Double(W), alpha: 1).composited(over: frame) }
            var pbo: CVPixelBuffer?
            guard let pool = adaptor.pixelBufferPool else { throw VideoCardExport.Failure.message("no pixel buffer pool") }
            CVPixelBufferPoolCreatePixelBuffer(nil, pool, &pbo)
            guard let pb = pbo else { throw VideoCardExport.Failure.message("could not make a frame") }
            ctx.render(frame, to: pb, bounds: CGRect(x: 0, y: 0, width: W, height: H), colorSpace: cs)
            adaptor.append(pb, withPresentationTime: CMTime(value: Int64(f), timescale: 30))
            if f % 15 == 0 { progress?(Double(f) / Double(frames)); ctx.clearCaches() }
          }
        }
        input.markAsFinished()
        pushSound(until: aFrames, wait: true); if !aDone { ain?.markAsFinished(); aDone = true }
        let sem = DispatchSemaphore(value: 0); writer.finishWriting { sem.signal() }; sem.wait()
        guard writer.status == .completed else { throw VideoCardExport.Failure.message("the video could not be finished: \(writer.error?.localizedDescription ?? "")") }
        let bytes = (try? FileManager.default.attributesOfItem(atPath: output.path)[.size] as? Int) ?? 0
        return VideoCardExport.Result(url: output, bytes: bytes, seconds: total)
    }
}

/// Where and when a photo or video was taken, read from the file itself (Race Log photo check-in, Dec 21 2026). The picker hands over the
/// original file, so no photo library permission is needed. Returns ["lat", "lon", "taken"] where known: taken is the camera's local time,
/// "yyyy-MM-ddTHH:mm:ss" (photos: EXIF DateTimeOriginal; videos: the creation date in its own time zone). Empty when the file carries neither.
enum MediaMeta {
    static func image(_ url: URL) -> [String: Any] {
        guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
              let p = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any] else { return [:] }
        var out: [String: Any] = [:]
        if let g = p[kCGImagePropertyGPSDictionary] as? [CFString: Any], let la = g[kCGImagePropertyGPSLatitude] as? Double, let lo = g[kCGImagePropertyGPSLongitude] as? Double {
            out["lat"] = (g[kCGImagePropertyGPSLatitudeRef] as? String) == "S" ? -la : la
            out["lon"] = (g[kCGImagePropertyGPSLongitudeRef] as? String) == "W" ? -lo : lo
        }
        if let e = p[kCGImagePropertyExifDictionary] as? [CFString: Any], let d = e[kCGImagePropertyExifDateTimeOriginal] as? String, d.count >= 19 {
            let c = Array(d)   // "2026:11:27 14:05:33"
            out["taken"] = String(c[0..<4]) + "-" + String(c[5..<7]) + "-" + String(c[8..<10]) + "T" + String(c[11..<19])
        }
        return out
    }

    static func video(_ url: URL) async -> [String: Any] {
        let asset = AVURLAsset(url: url)
        var out: [String: Any] = [:]
        let items = ((try? await asset.load(.metadata)) ?? []) + ((try? await asset.loadMetadata(for: .quickTimeMetadata)) ?? [])
        for it in items where it.identifier == .quickTimeMetadataLocationISO6709 || it.commonKey == .commonKeyLocation {
            if let s = try? await it.load(.stringValue), let (la, lo) = iso6709(s) { out["lat"] = la; out["lon"] = lo; break }
        }
        for it in items where it.identifier == .quickTimeMetadataCreationDate || it.commonKey == .commonKeyCreationDate {
            if let s = try? await it.load(.stringValue), s.count >= 19 { out["taken"] = String(s.prefix(19)); break }   // "2026-11-27T14:05:33+0100": the local time comes first
        }
        return out
    }

    /// "+37.7858-122.4064+010.000/" -> (37.7858, -122.4064)
    static func iso6709(_ s: String) -> (Double, Double)? {
        var nums: [Double] = [], cur = ""
        for ch in s + "/" {
            if (ch == "+" || ch == "-" || ch == "/") && !cur.isEmpty { if let v = Double(cur) { nums.append(v) }; cur = "" }
            if ch == "+" || ch == "-" || ch == "." || ch.isNumber { cur.append(ch) }
        }
        return nums.count >= 2 ? (nums[0], nums[1]) : nil
    }
}
