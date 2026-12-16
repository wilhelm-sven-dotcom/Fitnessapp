import Foundation
import HealthKit

/// Nur nach ausdrücklicher Bestätigung des aktuellen Check-ins aufrufen.
/// Es werden keine Proben geschrieben, gespeichert oder an die Webansicht gereicht.
@MainActor
final class Gesundheit {
    private let store = HKHealthStore()

    private enum Fehler: LocalizedError {
        case nichtVerfuegbar, keineDaten

        var errorDescription: String? {
            switch self {
            case .nichtVerfuegbar: return "Apple Health ist nicht verfügbar."
            case .keineDaten: return "Keine aktuellen freigegebenen Werte gefunden."
            }
        }
    }

    private struct Tag {
        let start: Date
        let gestern: Date
        let abend: Date
        let mittag: Date
        var schlaf: [DateInterval] = []
        var puls: [Int] = []
        var aktiv: Int?
    }

    func lesen() async throws -> [String: Any] {
        guard HKHealthStore.isHealthDataAvailable(),
              let schlaf = HKObjectType.categoryType(forIdentifier: .sleepAnalysis),
              let puls = HKObjectType.quantityType(forIdentifier: .restingHeartRate),
              let aktiv = HKObjectType.quantityType(forIdentifier: .appleExerciseTime)
        else { throw Fehler.nichtVerfuegbar }

        let lesen: Set<HKObjectType> = [schlaf, puls, aktiv]
        try await store.requestAuthorization(toShare: [], read: lesen)
        try Task.checkCancellation()

        let jetzt = Date()
        var kalender = Calendar(identifier: .gregorian)
        kalender.timeZone = .current
        let heute = kalender.startOfDay(for: jetzt)
        var tage: [Tag] = []
        for i in 0...14 {
            guard let tag = kalender.date(byAdding: .day, value: -i, to: heute),
                  let gestern = kalender.date(byAdding: .day, value: -i - 1, to: heute),
                  let abend = kalender.date(bySettingHour: 18, minute: 0, second: 0, of: gestern),
                  let mittag = kalender.date(bySettingHour: 12, minute: 0, second: 0, of: tag)
            else { throw Fehler.keineDaten }
            tage.append(Tag(start: tag, gestern: gestern, abend: abend, mittag: mittag))
        }

        // Jede Datenart ist einzeln optional. Fehlende Freigaben sind von
        // fehlenden Messungen nicht zu unterscheiden und zählen nie als Null.
        let alt = tage[14]
        let schlafwerte = (try? await proben(schlaf, ab: alt.abend, bis: jetzt)) ?? []
        let eingeschlafen: Set<Int> = [
            HKCategoryValueSleepAnalysis.asleepUnspecified.rawValue,
            HKCategoryValueSleepAnalysis.asleepCore.rawValue,
            HKCategoryValueSleepAnalysis.asleepDeep.rawValue,
            HKCategoryValueSleepAnalysis.asleepREM.rawValue
        ]
        for case let wert as HKCategorySample in schlafwerte {
            guard eingeschlafen.contains(wert.value), wert.endDate <= jetzt,
                  wert.endDate > wert.startDate,
                  wert.endDate.timeIntervalSince(wert.startDate) <= 16 * 3600,
                  let i = tage.firstIndex(where: { $0.abend < wert.endDate && $0.mittag > wert.startDate }),
                  tage[i].schlaf.count < 5000 else { continue }
            let fenster = DateInterval(start: max(tage[i].abend, wert.startDate),
                                       end: min(tage[i].mittag, wert.endDate))
            tage[i].schlaf.append(fenster)
        }

        try Task.checkCancellation()
        let pulswerte = (try? await proben(puls, ab: alt.start, bis: jetzt)) ?? []
        let proMinute = HKUnit.count().unitDivided(by: HKUnit.minute())
        for case let wert as HKQuantitySample in pulswerte {
            guard wert.endDate <= jetzt, wert.startDate <= wert.endDate,
                  let n = begrenze(wert.quantity.doubleValue(for: proMinute), 20...200),
                  let i = tage.firstIndex(where: { $0.start == kalender.startOfDay(for: wert.startDate) }),
                  tage[i].puls.count < 1000 else { continue }
            tage[i].puls.append(n)
        }

        try Task.checkCancellation()
        // Nur den Trainingsring als aggregierte Minuten, keine anderen
        // Ringe, Workouts oder Kalorien. Heute ist noch nicht abgeschlossen.
        if let ring = try? await minuten(aktiv, ab: alt.gestern, bis: heute) {
            for i in tage.indices {
                if let menge = ring.statistics(for: tage[i].gestern)?.sumQuantity() {
                    tage[i].aktiv = begrenze(menge.doubleValue(for: .minute()), 0...1440)
                }
            }
        }

        try Task.checkCancellation()
        guard kalender.isDate(Date(), inSameDayAs: heute) else { throw Fehler.keineDaten }
        var werte: [String: Int] = [:]
        var ueblich: [String: Int] = [:]
        func uebernehme(_ name: String, _ messungen: [Int?]) {
            guard let aktuell = messungen[0] else { return }
            werte[name] = aktuell
            ueblich[name] = median(messungen.dropFirst().compactMap { $0 }, mindestens: 5)
        }
        uebernehme("schlafMin", tage.map { dauer($0.schlaf) })
        uebernehme("ruhepuls", tage.map { median($0.puls, mindestens: 1) })
        uebernehme("aktivMinGestern", tage.map { $0.aktiv })
        guard !werte.isEmpty else { throw Fehler.keineDaten }

        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.calendar = kalender
        format.timeZone = kalender.timeZone
        format.dateFormat = "yyyy-MM-dd"
        var auszug: [String: Any] = ["datum": format.string(from: heute), "ueblich": ueblich]
        for (name, wert) in werte { auszug[name] = wert }
        return auszug
    }

    private func proben(_ typ: HKSampleType, ab: Date, bis: Date) async throws -> [HKSample] {
        let fenster = HKQuery.predicateForSamples(withStart: ab, end: bis, options: [])
        return try await withCheckedThrowingContinuation { fortsetzung in
            let query = HKSampleQuery(sampleType: typ, predicate: fenster, limit: HKObjectQueryNoLimit,
                                      sortDescriptors: nil) { _, daten, fehler in
                if let fehler { fortsetzung.resume(throwing: fehler) }
                else { fortsetzung.resume(returning: daten ?? []) }
            }
            store.execute(query)
        }
    }

    private func minuten(_ typ: HKQuantityType, ab: Date, bis: Date) async throws -> HKStatisticsCollection {
        let fenster = HKQuery.predicateForSamples(withStart: ab, end: bis, options: [.strictStartDate, .strictEndDate])
        return try await withCheckedThrowingContinuation { fortsetzung in
            let query = HKStatisticsCollectionQuery(quantityType: typ, quantitySamplePredicate: fenster,
                options: .cumulativeSum, anchorDate: bis, intervalComponents: DateComponents(day: 1))
            query.initialResultsHandler = { _, werte, fehler in
                if let werte { fortsetzung.resume(returning: werte) }
                else { fortsetzung.resume(throwing: fehler ?? Fehler.keineDaten) }
            }
            store.execute(query)
        }
    }

    private func begrenze(_ wert: Double, _ bereich: ClosedRange<Int>) -> Int? {
        guard wert.isFinite, wert >= Double(bereich.lowerBound), wert <= Double(bereich.upperBound)
        else { return nil }
        return Int(wert.rounded())
    }

    // Reale Zeitdifferenzen auch bei Zeitumstellung. Überschneidungen
    // verschiedener Geräte und Apps nur einmal zählen.
    private func dauer(_ intervalle: [DateInterval]) -> Int? {
        var sekunden: TimeInterval = 0
        var bis = Date.distantPast
        for schlaf in intervalle.sorted(by: { $0.start < $1.start }) {
            sekunden += max(0, schlaf.end.timeIntervalSince(max(schlaf.start, bis)))
            bis = max(bis, schlaf.end)
        }
        return begrenze((sekunden / 60).rounded(), 1...960)
    }

    private func median(_ werte: [Int], mindestens: Int) -> Int? {
        guard werte.count >= mindestens else { return nil }
        let liste = werte.sorted()
        let i = liste.count / 2
        return liste.count.isMultiple(of: 2) ? (liste[i - 1] + liste[i] + 1) / 2 : liste[i]
    }
}
