import AVFoundation
import UIKit

/// Kurze, lokal erzeugte Signale. iOS mischt die Musik anderer Apps dazu
/// und senkt sie nur für die Dauer des Signals ab. Die Systemlautstärke bleibt gleich.
@MainActor
final class Signale {
    private let auswahl = UISelectionFeedbackGenerator()
    private let leicht = UIImpactFeedbackGenerator(style: .light)
    private let mittel = UIImpactFeedbackGenerator(style: .medium)
    private let fest = UIImpactFeedbackGenerator(style: .rigid)
    private let stark = UIImpactFeedbackGenerator(style: .heavy)
    private let meldung = UINotificationFeedbackGenerator()

    private var engine: AVAudioEngine?
    private var spieler: AVAudioPlayerNode?
    private var freigabe: Task<Void, Never>?
    private var aktiv = false
    private var folge = 0

    func haptik(_ art: String) {
        switch art {
        case "tick": auswahl.selectionChanged()
        case "tippen": leicht.impactOccurred()
        case "satz": mittel.impactOccurred()
        case "countdown": fest.impactOccurred()
        case "start": stark.impactOccurred()
        case "ende": meldung.notificationOccurred(.warning)
        case "erfolg": meldung.notificationOccurred(.success)
        default: break
        }
    }

    /// Die Stufen 0, 0.5, 1, 2 und 3 entsprechen den App-Einstellungen.
    func signal(_ art: String, lautstaerke: Double) {
        guard lautstaerke.isFinite, lautstaerke > 0 else {
            stopp()
            return
        }
        guard let ton = Self.klang(art, stufe: min(3, lautstaerke)) else { return }
        // Beim schnellen Wechsel darf der vorherige Abschluss den neuen Ton
        // nicht abschneiden. Session und Ausgaberoute nur für kurze Zeit halten.
        beendeTon()
        let nummer = folge
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playback, mode: .default, options: [.mixWithOthers, .duckOthers])
            try session.setActive(true)
            aktiv = true

            let ausgabe = AVAudioEngine()
            let quelle = AVAudioPlayerNode()
            engine = ausgabe
            spieler = quelle
            ausgabe.attach(quelle)
            ausgabe.connect(quelle, to: ausgabe.mainMixerNode, format: ton.format)
            try ausgabe.start()
            quelle.scheduleBuffer(ton, completionCallbackType: .dataPlayedBack) { [weak self] _ in
                // Audio-Callbacks dürfen den Graphen nicht selbst anhalten.
                Task { @MainActor [weak self] in
                    guard let self, self.folge == nummer else { return }
                    self.stopp()
                }
            }
            quelle.play()
            // Auch nach einer Unterbrechung ohne Callback die Musik freigeben.
            freigabe = Task { [weak self] in
                do { try await Task.sleep(for: .milliseconds(1300)) } catch { return }
                guard let self, self.folge == nummer else { return }
                self.stopp()
            }
        } catch {
            stopp()
        }
    }

    private func beendeTon() {
        folge &+= 1
        freigabe?.cancel()
        freigabe = nil
        spieler?.stop()
        engine?.stop()
        spieler = nil
        engine = nil
    }

    func stopp() {
        beendeTon()
        guard aktiv else { return }
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        aktiv = false
    }

    // Gleiche Frequenzen und Hüllkurve wie im Web-Training. Alle Teiltöne
    // liegen im selben Audiopuffer, damit ihre Abstände auch unter Last stimmen.
    private static func klang(_ art: String, stufe: Double) -> AVAudioPCMBuffer? {
        let toene: [(hz: Double, dauer: Int, ab: Int)]
        let pegel: Double
        switch art {
        case "tick":
            pegel = 0.24
            toene = [(1397, 105, 0), (1397, 130, 165)]
        case "start":
            pegel = 0.28
            toene = [(1046, 155, 0), (1568, 260, 200)]
        case "ende":
            pegel = 0.29
            toene = [(1760, 155, 0), (1397, 155, 200), (1046, 305, 400)]
        default:
            return nil
        }
        let maxPegel = min(0.82, pegel * stufe)
        let anzahl = (toene.map { $0.ab + $0.dauer }.max() ?? 0) * 48
        guard let format = AVAudioFormat(standardFormatWithSampleRate: 48_000, channels: 1),
              let puffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(anzahl)),
              let samples = puffer.floatChannelData?[0] else { return nil }
        puffer.frameLength = AVAudioFrameCount(anzahl)
        for i in 0..<anzahl { samples[i] = 0 }
        for ton in toene {
            let dauer = ton.dauer * 48
            let schritt = 2 * Double.pi * ton.hz / format.sampleRate
            for i in 0..<dauer {
                let anstieg = Double(i) / (8 * 48)
                let abfall = Double(dauer - i - 1) / (35 * 48)
                let amplit = maxPegel * min(1, anstieg, abfall)
                samples[ton.ab * 48 + i] = Float(amplit * sin(Double(i) * schritt))
            }
        }
        return puffer
    }
}
