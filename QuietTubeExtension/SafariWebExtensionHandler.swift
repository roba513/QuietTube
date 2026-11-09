import SafariServices

/// Native messages are not a settings bridge.
/// Popup values stay in browser.storage.local. This handler only tells the
/// extension that the containing app is a setup screen.
final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let response = NSExtensionItem()
        response.userInfo = [
            SFExtensionMessageKey: [
                "ok": false,
                "role": "setup-only"
            ]
        ]
        context.completeRequest(returningItems: [response], completionHandler: nil)
    }
}
