import Foundation
import Capacitor
import AVFoundation
import AVKit
import PhotosUI
import UIKit
import UniformTypeIdentifiers

/// JavaScript side: window.Capacitor.Plugins.VideoCard  (pickMedia / makeVideoCard / makeSlideshow / previewVideo / shareFile / deleteVideo)
/// The Race Log's video card, made natively: the phone's own video tools lay the card's overlay (a transparent PNG the web page draws) over the first seconds of the clip
/// in a second or two, instead of recording the screen in real time. A picked clip is kept as a real file in Documents/RaceLog.
@objc(VideoCardPlugin)
public class VideoCardPlugin: CAPPlugin, CAPBridgedPlugin, PHPickerViewControllerDelegate {
    public let identifier = "VideoCardPlugin"
    public let jsName = "VideoCard"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "pickMedia", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "makeVideoCard", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "makeSlideshow", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "previewVideo", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "deleteVideo", returnType: CAPPluginReturnPromise)
    ]

    private var pickCall: CAPPluginCall?

    private var folder: URL {
        let d = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("RaceLog", isDirectory: true)
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }
    private func clipURL(_ id: String) -> URL { folder.appendingPathComponent((id as NSString).lastPathComponent) }

    // MARK: picking

    @objc func pickMedia(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            var cfg = PHPickerConfiguration(photoLibrary: .shared())
            cfg.filter = .any(of: [.images, .videos])
            cfg.selectionLimit = 1
            cfg.preferredAssetRepresentationMode = .current
            let picker = PHPickerViewController(configuration: cfg)
            picker.delegate = self
            self.pickCall = call
            guard let vc = self.bridge?.viewController else { call.reject("no view controller"); self.pickCall = nil; return }
            vc.present(picker, animated: true)
        }
    }

    public func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        guard let call = pickCall else { return }
        pickCall = nil
        guard let item = results.first?.itemProvider else { call.resolve(["cancelled": true]); return }
        if item.hasItemConformingToTypeIdentifier(UTType.movie.identifier) {
            item.loadFileRepresentation(forTypeIdentifier: UTType.movie.identifier) { url, error in
                guard let url = url else { call.reject("could not read the video: \(error?.localizedDescription ?? "")"); return }
                // the system deletes the temporary file when this closure returns: copy it now
                let ext = url.pathExtension.isEmpty ? "mov" : url.pathExtension.lowercased()
                let id = UUID().uuidString + "." + ext
                let dest = self.clipURL(id)
                do { try? FileManager.default.removeItem(at: dest); try FileManager.default.copyItem(at: url, to: dest) } catch { call.reject("could not keep the video: \(error.localizedDescription)"); return }
                Task {
                    let asset = AVURLAsset(url: dest)
                    let dur = (try? await asset.load(.duration)).map { CMTimeGetSeconds($0) } ?? 0
                    var w = 0.0, h = 0.0
                    if let t = try? await asset.loadTracks(withMediaType: .video).first, let n = try? await t.load(.naturalSize), let pt = try? await t.load(.preferredTransform) {
                        let r = CGRect(origin: .zero, size: n).applying(pt); w = Double(abs(r.width)); h = Double(abs(r.height))
                    }
                    let gen = AVAssetImageGenerator(asset: asset); gen.appliesPreferredTrackTransform = true; gen.maximumSize = CGSize(width: 1600, height: 1600)
                    var poster = ""
                    if let cg = try? gen.copyCGImage(at: CMTime(seconds: min(0.2, max(0, dur / 2)), preferredTimescale: 600), actualTime: nil), let d = UIImage(cgImage: cg).jpegData(compressionQuality: 0.86) { poster = d.base64EncodedString() }
                    let bytes = (try? FileManager.default.attributesOfItem(atPath: dest.path)[.size] as? Int) ?? 0
                    let meta = await MediaMeta.video(dest)   // where and when it was filmed: a Race Log check-in by photo
                    call.resolve(["kind": "video", "id": id, "dur": dur, "w": w, "h": h, "bytes": bytes, "poster": poster, "meta": meta])
                }
            }
        } else if item.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
            // the original file first: it carries where and when the photo was taken (a Race Log check-in by photo); the shrunk copy does not
            item.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, _ in
                var meta: [String: Any] = [:], img: UIImage? = nil
                if let url = url { meta = MediaMeta.image(url); if let d = try? Data(contentsOf: url) { img = UIImage(data: d) } }
                if let img = img { call.resolve(["kind": "image", "image": Self.shrunk(img), "meta": meta]); return }
                self.loadPlainImage(item, call)
            }
        } else if item.canLoadObject(ofClass: UIImage.self) { loadPlainImage(item, call)
        } else { call.resolve(["cancelled": true]) }
    }

    private func loadPlainImage(_ item: NSItemProvider, _ call: CAPPluginCall) {
        item.loadObject(ofClass: UIImage.self) { obj, error in
            guard let img = obj as? UIImage else { call.reject("could not read the photo: \(error?.localizedDescription ?? "")"); return }
            call.resolve(["kind": "image", "image": Self.shrunk(img)])
        }
    }

    /// at most 1600 px on the long side, JPEG, base64; drawing applies the photo's orientation
    private static func shrunk(_ img: UIImage) -> String {
        let s = min(1, 1600 / max(img.size.width, img.size.height))
        let size = CGSize(width: (img.size.width * s).rounded(), height: (img.size.height * s).rounded())
        let fmt = UIGraphicsImageRendererFormat.default(); fmt.scale = 1
        return UIGraphicsImageRenderer(size: size, format: fmt).jpegData(withCompressionQuality: 0.86) { _ in img.draw(in: CGRect(origin: .zero, size: size)) }.base64EncodedString()
    }

    // MARK: the video card

    @objc func makeVideoCard(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let b64 = call.getString("overlay"), let overlayData = Data(base64Encoded: b64), let overlay = UIImage(data: overlayData)?.cgImage else { call.reject("missing fields"); return }
        let seconds = call.getDouble("seconds") ?? 6, W = CGFloat(call.getDouble("width") ?? 1080), H = CGFloat(call.getDouble("height") ?? 1920)
        let src = clipURL(id)
        guard FileManager.default.fileExists(atPath: src.path) else { call.reject("the clip is no longer on this phone"); return }
        Task {
            let out = FileManager.default.temporaryDirectory.appendingPathComponent("trackside-pass-race-\(Int(Date().timeIntervalSince1970)).mp4")
            do {
                let res = try await VideoCardExport.export(source: src, overlay: overlay, seconds: seconds, width: W, height: H, output: out) { [weak self] p in
                    self?.notifyListeners("progress", data: ["p": Double(p)])
                }
                call.resolve(["path": res.url.path, "bytes": res.bytes, "seconds": res.seconds])
            } catch { call.reject("could not make the video: \(error)") }
        }
    }

    // MARK: the season video

    /// `cards`: the Story-size season cards as base64 PNGs, `seconds`: how long each is shown. Returns the same {path, bytes, seconds} as makeVideoCard, and fires "progress" events.
    @objc func makeSlideshow(_ call: CAPPluginCall) {
        guard let raw = call.getArray("cards"), !raw.isEmpty else { call.reject("missing cards"); return }
        let imgs: [CGImage] = raw.compactMap { ($0 as? String).flatMap { Data(base64Encoded: $0) }.flatMap { UIImage(data: $0)?.cgImage } }
        guard imgs.count == raw.count else { call.reject("could not read the cards"); return }
        let secs: [Double] = (call.getArray("seconds") ?? []).compactMap { ($0 as? NSNumber)?.doubleValue }
        let tr = call.getDouble("transition") ?? 0.6, zoom = call.getDouble("zoom") ?? 0.06, W = call.getInt("width") ?? 1080, H = call.getInt("height") ?? 1920
        let durations = secs.count == imgs.count ? secs : Array(repeating: 3.0, count: imgs.count)
        // optional: a piece of one of the person's clips under each card ({id,start} or null; the cards are then transparent where the clip shows)
        let clipSpecs: [SlideClip?] = (call.getArray("clips") ?? []).map { item in
            guard let d = item as? [String: Any], let id = d["id"] as? String else { return nil }
            let url = self.clipURL(id); guard FileManager.default.fileExists(atPath: url.path) else { return nil }
            return SlideClip(url: url, start: (d["start"] as? NSNumber)?.doubleValue ?? 0)
        }
        Task.detached(priority: .userInitiated) {
            let out = FileManager.default.temporaryDirectory.appendingPathComponent("trackside-pass-season-\(Int(Date().timeIntervalSince1970)).mp4")
            do {
                let res = try SlideshowExport.export(cards: imgs, seconds: durations, clips: clipSpecs, transition: tr, zoom: zoom, width: W, height: H, output: out) { [weak self] p in
                    self?.notifyListeners("progress", data: ["p": p])
                }
                call.resolve(["path": res.url.path, "bytes": res.bytes, "seconds": res.seconds])
            } catch { call.reject("could not make the video: \(error)") }
        }
    }

    // MARK: play and share

    @objc func previewVideo(_ call: CAPPluginCall) {
        guard let path = call.getString("path") else { call.reject("missing path"); return }
        DispatchQueue.main.async {
            let pv = AVPlayerViewController(); pv.player = AVPlayer(url: URL(fileURLWithPath: path))
            self.bridge?.viewController?.present(pv, animated: true) { pv.player?.play() }
            call.resolve()
        }
    }

    @objc func shareFile(_ call: CAPPluginCall) {
        guard let path = call.getString("path") else { call.reject("missing path"); return }
        DispatchQueue.main.async {
            let av = UIActivityViewController(activityItems: [URL(fileURLWithPath: path)], applicationActivities: nil)
            if let pop = av.popoverPresentationController, let v = self.bridge?.viewController?.view { pop.sourceView = v; pop.sourceRect = CGRect(x: v.bounds.midX, y: v.bounds.maxY - 40, width: 1, height: 1); pop.permittedArrowDirections = [] }
            av.completionWithItemsHandler = { _, done, _, _ in call.resolve(["done": done]) }
            self.bridge?.viewController?.present(av, animated: true)
        }
    }

    @objc func deleteVideo(_ call: CAPPluginCall) {
        if let id = call.getString("id") { try? FileManager.default.removeItem(at: clipURL(id)) }
        call.resolve()
    }
}
