import Foundation
import SwiftUI
import WatchConnectivity
import WatchKit

@main
@MainActor
struct SpotterWatchApp: App {
    @StateObject private var pause = PausenEmpfang()

    var body: some Scene {
        WindowGroup {
            PausenAnzeige(pause: pause)
        }
    }
}

@MainActor
private final class PausenEmpfang: NSObject, ObservableObject, WCSessionDelegate {
    @Published private(set) var ende: Date?
    @Published private(set) var beendet = false
    private var letzterStand: Double = 0

    override init() {
        super.init()
        guard WCSession.isSupported() else { return }
        let session = WCSession.default
        session.delegate = self
        session.activate()
    }

    nonisolated func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState,
                             error: Error?) {
        guard activationState == .activated else { return }
        empfangen(session.receivedApplicationContext)
    }

    nonisolated func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        empfangen(applicationContext)
    }

    nonisolated func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
        empfangen(message)
    }

    private nonisolated func empfangen(_ daten: [String: Any]) {
        guard let stand = daten["stand"] as? Double, stand.isFinite,
              let bis = daten["bis"] as? Double, bis.isFinite, bis >= 0 else { return }
        Task { @MainActor [weak self] in
            // Kontext und Direktnachricht können in anderer Reihenfolge eintreffen.
            guard let self, stand > self.letzterStand else { return }
            self.letzterStand = stand
            let zeit = Date(timeIntervalSince1970: bis / 1000)
            self.beendet = false
            self.ende = zeit > Date() ? zeit : nil
        }
    }

    func abschliessen(_ zeit: Date) {
        guard ende == zeit else { return }
        ende = nil
        beendet = true
    }
}

@MainActor
private struct PausenAnzeige: View {
    @ObservedObject var pause: PausenEmpfang
    @Environment(\.scenePhase) private var phase

    var body: some View {
        let jetzt = Date()
        VStack(spacing: 6) {
            if let ende = pause.ende, ende > jetzt {
                Image(systemName: "timer").foregroundStyle(.yellow).accessibilityHidden(true)
                Text("Satzpause").font(.headline)
                // Absolute Zeit statt Zählen von Ticks. So stimmt die Anzeige
                // auch nach dem Senken des Handgelenks oder bei Verbindungsverlust.
                Text(timerInterval: jetzt...ende, countsDown: true, showsHours: false)
                    .font(.system(size: 50, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .multilineTextAlignment(.center)
                    .minimumScaleFactor(0.55)
                    .lineLimit(1)
            } else if pause.beendet {
                Image(systemName: "checkmark.circle.fill").foregroundStyle(.green).accessibilityHidden(true)
                Text("Pause vorbei").font(.headline)
            } else {
                Image(systemName: "dumbbell.fill").foregroundStyle(.yellow).accessibilityHidden(true)
                Text("Spotter").font(.headline)
                Text("Starte deine Satzpause auf dem iPhone.").font(.footnote).foregroundStyle(.secondary)
            }
        }
        .multilineTextAlignment(.center)
        .task(id: phase == .active ? pause.ende : nil) {
            guard phase == .active, let ende = pause.ende else { return }
            let rest = ende.timeIntervalSinceNow
            if rest > 0 {
                do { try await Task.sleep(for: .seconds(rest)) } catch { return }
            }
            guard !Task.isCancelled, pause.ende == ende else { return }
            pause.abschliessen(ende)
            // Keine verspätete Meldung beim späteren Öffnen der App.
            if rest > 0 && ende.timeIntervalSinceNow > -1 {
                WKInterfaceDevice.current().play(.success)
            }
        }
    }
}
