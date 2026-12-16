# Spotter für iPhone und Apple Watch

Die iPhone-App öffnet die aktuelle Trainingsoberfläche von [Spotter](https://fitnessapp-blush.vercel.app/) in einer eigenen Webansicht. Sie braucht beim ersten Start Internet. Die Trainingslogik und der Gerätekatalog werden weiterhin über die Web-App aktualisiert. Der Code für Töne, Haptik, Apple Health und die Kopplung mit der Uhr läuft auf dem iPhone. Die Watch-App ist ein Begleiter für Satzpausen.

## Trainingsverlauf mitnehmen

Safari, eine installierte Web-App und die iPhone-App haben getrennte lokale Speicher. Schließe eine angefangene Einheit zuerst ab. Wähle in der bisherigen App **Einstellungen → Daten → Daten exportieren** und sichere die JSON-Datei geschützt. In der neuen, noch leeren App findest du an derselben Stelle **Backup einspielen**. Prüfe danach deine Einheiten, deine Geräteauswahl und die letzten Gewichte. Bewahre die alte Installation und die Sicherung auf, bis alles stimmt. Bei aktiver Kontosynchronisation zuerst mit demselben Konto anmelden und den Verlauf prüfen, bevor du eine Sicherung einspielst.

## Auf dem Mac ausprobieren

Benötigt werden Xcode mit einem iOS-Simulator ab iOS 17 und für das gekoppelte Gerätepaar das watchOS-SDK ab Version 10. Das Projekt verwendet nur Apple-Frameworks.

1. Öffne `Spotter.xcodeproj` und wähle das Schema **SpotterSimulator** und ein simuliertes iPhone.
2. Starte die App mit ⌘R. Die Tests der Webansicht laufen mit ⌘U.
3. Alternativ kannst du die fertige Simulator-App entpacken und in ein gestartetes passendes iPhone-Simulatorfenster ziehen. Sie ist ausschließlich für den Simulator gebaut.

## Auf dem iPhone testen

1. Wähle im Projekt für **Spotter** und **SpotterWatch** unter **Signing & Capabilities** dein Apple-Entwicklerteam mit HealthKit-Berechtigung. Verwende automatische Signierung.
2. Wenn die App-IDs bereits belegt sind, ändere die Basis-ID `de.spotter.training` und die zugehörige Watch-ID mit der Endung `.watchkitapp` gemeinsam. Aktualisiere auch `WKCompanionAppBundleIdentifier` in `SpotterWatch/Info.plist` auf die Basis-ID.
3. Wähle das Schema **Spotter**, ein verbundenes iPhone mit aktiviertem Entwicklermodus und starte mit ⌘R. Für einen Test der Uhr installiere die Begleit-App auf der gekoppelten Watch.
4. Eine Verteilung über TestFlight benötigt eine signierte Archivversion, eine zugehörige App in App Store Connect sowie die passenden Berechtigungen. Das Projekt enthält keine Signaturschlüssel.

## Auf den Geräten prüfen

- **Gym-Modus**. Starte Musik, stelle die Systemlautstärke zunächst niedrig ein und tippe auf **iPhone-Endsignal testen**. Prüfe danach den Countdown und die Vibration mit Lautsprecher und Kopfhörern. Bei einem Signal bittet die App iOS um eine kurze Absenkung der Musik. Lautstärke und Ausgaberoute bleiben unter Kontrolle des Systems.
- **Satzpause**. Öffne Spotter auf der Watch. Starte, verlängere und beende eine Pause am iPhone. Die Uhr erhält nur die Endzeit und den Zeitpunkt der Änderung. Sie meldet das Ende haptisch, wenn die Watch-App aktiv ist. Verzögerungen bei getrennter Verbindung sind möglich. Eine zuverlässige Meldung bei gesperrtem iPhone oder im Hintergrund ist nicht gewährleistet.
- **Tagesform**. Fordere Apple Health im Check-in an und bestätige den einzelnen Abruf. HealthKit erlaubt nur lesenden Zugriff. Du kannst Schlaf, Ruhepuls und Trainingsminuten einzeln freigeben. Spotter verwendet Tageswerte und soweit verfügbar Vergleichswerte aus den vorangegangenen 14 Tagen. Erst nach deiner Bestätigung werden die vorgeschlagenen Stufen der Tagesform übernommen. Die App speichert die Messwerte nicht. Ein abgelehnter Abruf lässt die manuelle Eingabe verfügbar.
- **Daten**. Prüfe Export und Wiederherstellung vor dem ersten echten Training mit einer Testeinheit. Zugangsdaten, Gesundheitsdaten und Sicherungen gehören weder in dieses Projekt noch in öffentliche Fehlerberichte.
