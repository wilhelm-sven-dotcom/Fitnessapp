import Foundation
import WatchConnectivity

/// Die Uhr erhält ausschließlich die Endzeit der Pause und den Zeitpunkt
/// der Änderung in Unix-Millisekunden. Das iPhone bleibt für die Pause zuständig.
@MainActor
final class WatchSender: NSObject, WCSessionDelegate {
    private var aktuell: [String: Double]?

    override init() {
        super.init()
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        session.delegate = self
        session.activate()
    }

    func pause(bis: Double) {
        guard WCSession.isSupported(), bis.isFinite, bis >= 0 else { return }
        let jetzt = Date().timeIntervalSince1970 * 1000
        let ende = bis > jetzt ? bis : 0
        guard aktuell?["bis"] != ende else { return }
        let stand = max(jetzt, (aktuell?["stand"] ?? 0).nextUp)
        aktuell = ["bis": ende, "stand": stand]
        senden()
    }

    private func senden() {
        guard let aktuell else { return }
        let session = WCSession.default
        guard session.activationState == .activated, session.isPaired, session.isWatchAppInstalled else { return }

        // Der Kontext ersetzt auch bei getrennter Verbindung die alte Pause.
        // Eine geöffnete Watch-App bekommt die Änderung zusätzlich sofort.
        try? session.updateApplicationContext(aktuell)
        if session.isReachable {
            session.sendMessage(aktuell, replyHandler: nil, errorHandler: nil)
        }
    }

    nonisolated func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState,
                             error: Error?) {
        guard activationState == .activated else { return }
        Task { @MainActor [weak self] in self?.senden() }
    }

    nonisolated func sessionWatchStateDidChange(_ session: WCSession) {
        Task { @MainActor [weak self] in self?.senden() }
    }

    nonisolated func sessionReachabilityDidChange(_ session: WCSession) {
        guard session.isReachable else { return }
        Task { @MainActor [weak self] in self?.senden() }
    }

    nonisolated func sessionDidBecomeInactive(_ session: WCSession) {}

    nonisolated func sessionDidDeactivate(_ session: WCSession) {
        // Beim Wechsel zu einer anderen gekoppelten Uhr erneut aktivieren.
        session.activate()
    }
}
