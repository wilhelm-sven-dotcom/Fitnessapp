import UIKit
import WebKit

/// Der Web-Prozess erhält weder eine allgemeine native API noch Dateipfade.
/// Er darf im Hauptfenster von Spotter genau vier Aktionen anfordern.
@MainActor
private final class Kanal: NSObject, WKScriptMessageHandlerWithReply {
    weak var app: TrainingsApp?

    func userContentController(_ userContentController: WKUserContentController,
                               didReceive message: WKScriptMessage,
                               replyHandler: @escaping (Any?, String?) -> Void) {
        guard let app else { replyHandler(nil, "Fenster geschlossen."); return }
        app.empfange(message, antwort: replyHandler)
    }
}

@MainActor
final class TrainingsApp: UIViewController, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private let kanal = Kanal()
    private let signale = Signale()
    private let gesundheit = Gesundheit()
    private let watch = WatchSender()
    private var web: WKWebView!
    private var seite = UUID()
    private var liest = false
    private var dateien: [ObjectIdentifier: URL] = [:]
    private let laden = UIActivityIndicatorView(style: .large)
    private let erneut = UIButton(type: .system)

    override func viewDidLoad() {
        super.viewDidLoad()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.limitsNavigationsToAppBoundDomains = true
        kanal.app = self
        config.userContentController.addScriptMessageHandler(kanal, contentWorld: .page, name: "spotter")
        web = WKWebView(frame: view.bounds, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.backgroundColor = .systemBackground
        view.addSubview(web)
        laden.hidesWhenStopped = true
        var stil = UIButton.Configuration.borderedProminent()
        stil.title = "Spotter erneut laden"
        stil.subtitle = "Prüfe deine Verbindung."
        stil.buttonSize = .large
        erneut.configuration = stil
        erneut.addTarget(self, action: #selector(start), for: .touchUpInside)
        for element in [laden as UIView, erneut as UIView] {
            element.translatesAutoresizingMaskIntoConstraints = false
            view.addSubview(element)
            NSLayoutConstraint.activate([
                element.centerXAnchor.constraint(equalTo: view.centerXAnchor),
                element.centerYAnchor.constraint(equalTo: view.centerYAnchor)
            ])
        }
        start()
    }

    @objc private func start() {
        erneut.isHidden = true
        laden.startAnimating()
        web.load(URLRequest(url: WebRegeln.start))
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        seite = UUID()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        laden.stopAnimating()
        erneut.isHidden = true
    }

    private func ladefehler(_ error: Error) {
        if (error as NSError).code == NSURLErrorCancelled { return }
        laden.stopAnimating()
        erneut.isHidden = false
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        ladefehler(error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        ladefehler(error)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        seite = UUID()
        webView.reload()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.targetFrame?.isMainFrame == false { decisionHandler(.allow); return }
        if action.shouldPerformDownload && action.sourceFrame.isMainFrame &&
            WebRegeln.intern(webView.url) && (url.scheme == "blob" || WebRegeln.intern(url)) {
            decisionHandler(.download)
        } else if WebRegeln.intern(url) {
            if action.targetFrame == nil {
                decisionHandler(.cancel)
                webView.load(action.request)
            } else {
                decisionHandler(.allow)
            }
        } else {
            decisionHandler(.cancel)
            if action.navigationType == .linkActivated && url.scheme == "https" {
                UIApplication.shared.open(url)
            }
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        guard frame.isMainFrame, WebRegeln.intern(webView.url), presentedViewController == nil else {
            completionHandler(false)
            return
        }
        bestaetigung("Spotter", text: message, weiter: "Bestätigen", ergebnis: completionHandler)
    }

    private func bestaetigung(_ titel: String, text: String, weiter: String,
                              ergebnis: @escaping (Bool) -> Void) {
        let frage = UIAlertController(title: titel, message: text, preferredStyle: .alert)
        frage.addAction(UIAlertAction(title: "Abbrechen", style: .cancel) { _ in ergebnis(false) })
        frage.addAction(UIAlertAction(title: weiter, style: .default) { _ in ergebnis(true) })
        present(frage, animated: true)
    }

    fileprivate func empfange(_ message: WKScriptMessage, antwort: @escaping (Any?, String?) -> Void) {
        let quelle = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, message.webView === web, quelle.protocol == "https",
              quelle.host == WebRegeln.domain, [0,443].contains(quelle.port),
              let eingabe = message.body as? [String: Any], let aktion = eingabe["aktion"] as? String,
              WebRegeln.erlaubt(aktion, seite: web.url) else {
            antwort(nil, "Aktion nicht verfügbar.")
            return
        }
        let art = eingabe["art"] as? String ?? ""
        switch aktion {
        case "haptik":
            signale.haptik(art)
        case "ton":
            guard ["tick","start","ende"].contains(art), let pegel = eingabe["lautstaerke"] as? Double,
                  pegel.isFinite && (0...3).contains(pegel) else { antwort(nil, "Ton ungültig."); return }
            signale.signal(art, lautstaerke: pegel)
        case "pause":
            if let bis = eingabe["bis"] as? Double, WebRegeln.pause(bis, jetzt: Date()) {
                watch.pause(bis: bis)
            } else { watch.pause(bis: 0) }
        case "gesundheit":
            gesundheitsfrage(antwort)
            return
        default:
            antwort(nil, "Unbekannte Aktion.")
            return
        }
        antwort(true, nil)
    }

    private func gesundheitsfrage(_ antwort: @escaping (Any?, String?) -> Void) {
        guard !liest, presentedViewController == nil, UIApplication.shared.applicationState == .active else {
            antwort(nil, "Health ist gerade nicht verfügbar.")
            return
        }
        liest = true
        let stand = seite
        let ziel = web.url
        bestaetigung("Apple Health für diesen Check-in?",
                     text: "Spotter zeigt Schlafdauer, Ruhepuls, Trainingsminuten und Vergleichswerte im aktuellen Check-in an. Die Messwerte werden dort nicht gespeichert.",
                     weiter: "Einmal abrufen") { [weak self] erlaubt in
            Task { @MainActor in
                guard let self else { antwort(nil, "Geschlossen."); return }
                defer { self.liest = false }
                guard erlaubt, stand == self.seite, ziel == self.web.url else {
                    antwort(nil, "Abgebrochen.")
                    return
                }
                do {
                    let auszug = try await self.gesundheit.lesen()
                    guard stand == self.seite, ziel == self.web.url, WebRegeln.erlaubt("gesundheit", seite: self.web.url) else {
                        antwort(nil, "Check-in geschlossen.")
                        return
                    }
                    antwort(auszug, nil)
                } catch { antwort(nil, "Keine aktuellen Health-Daten verfügbar.") }
            }
        }
    }

    // Export aus dem Trainingsverlauf über das iOS-Teilen-Menü sichern.
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let name = (suggestedFilename as NSString).lastPathComponent
        guard ["json", "csv", "png", "jpg", "pdf"].contains((name as NSString).pathExtension.lowercased()) else {
            completionHandler(nil)
            return
        }
        let verzeichnis = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        do {
            try FileManager.default.createDirectory(at: verzeichnis, withIntermediateDirectories: false)
            let datei = verzeichnis.appendingPathComponent(name)
            dateien[ObjectIdentifier(download)] = datei
            completionHandler(datei)
        } catch { completionHandler(nil) }
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let datei = dateien.removeValue(forKey: ObjectIdentifier(download)) else { return }
        let teilen = UIActivityViewController(activityItems: [datei], applicationActivities: nil)
        teilen.popoverPresentationController?.sourceView = view
        teilen.completionWithItemsHandler = { _, _, _, _ in
            try? FileManager.default.removeItem(at: datei.deletingLastPathComponent())
        }
        present(teilen, animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        guard let datei = dateien.removeValue(forKey: ObjectIdentifier(download)) else { return }
        try? FileManager.default.removeItem(at: datei.deletingLastPathComponent())
    }
}
