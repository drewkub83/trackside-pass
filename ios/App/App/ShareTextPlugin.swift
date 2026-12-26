import Capacitor
import LinkPresentation
import UIKit

/// The share sheet for words with a link, with our icon at the top (Dec 26 2026). A web page cannot set that icon: iOS shows its plain-text or
/// compass symbol. JavaScript side: window.Capacitor.Plugins.ShareText (shareText in js/app.js).
@objc(ShareTextPlugin)
public class ShareTextPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ShareTextPlugin"
    public let jsName = "ShareText"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise)
    ]

    @objc func share(_ call: CAPPluginCall) {
        guard let text = call.getString("text"), let url = URL(string: call.getString("url") ?? "") else { call.reject("missing text or url"); return }
        let link = SharedLink(url: url, title: call.getString("title") ?? "Trackside Pass")
        DispatchQueue.main.async {
            guard let top = self.bridge?.viewController, let view = top.view else { call.reject("no screen"); return }
            let sheet = UIActivityViewController(activityItems: [text, link], applicationActivities: nil)
            sheet.popoverPresentationController?.sourceView = view
            sheet.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.maxY - 40, width: 1, height: 1)
            sheet.completionWithItemsHandler = { _, done, _, _ in call.resolve(["done": done]) }
            top.present(sheet, animated: true)
        }
    }
}

private class SharedLink: NSObject, UIActivityItemSource {
    let url: URL, title: String
    init(url: URL, title: String) { self.url = url; self.title = title }
    func activityViewControllerPlaceholderItem(_ controller: UIActivityViewController) -> Any { url }
    func activityViewController(_ controller: UIActivityViewController, itemForActivityType type: UIActivity.ActivityType?) -> Any? { url }
    func activityViewController(_ controller: UIActivityViewController, subjectForActivityType type: UIActivity.ActivityType?) -> String { title }
    func activityViewControllerLinkMetadata(_ controller: UIActivityViewController) -> LPLinkMetadata? {
        let m = LPLinkMetadata(); m.originalURL = url; m.url = url; m.title = title
        if let icon = UIImage(named: "ShareIcon") { m.imageProvider = NSItemProvider(object: icon) }   // as iconProvider it is drawn small in a white square
        return m
    }
}
