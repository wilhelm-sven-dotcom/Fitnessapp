# spotter

Hochpersonalisierte Trainings-App für Muskelaufbau mit **ATLAS**, dem
KI-Trainingspartner, der jede Einheit frisch zusammenstellt und live durchs
Training begleitet. Der Name ist die Rolle: der Spotter, der Kumpel an der
Bank, der dich beim Heben sichert („Eine geht noch.“); die Bedienung spricht
schlichtes, freundliches Deutsch. Vorher hieß die App „Platte 311“. Ganzkörper-Fokus, Zeitfenster frei
wählbar (10–180 Minuten, Stufen oder eigene Zahl), mit besonderem Augenmerk auf einen empfindlichen unteren
Rücken.

## Wie die App funktioniert

**Heute (`/`)** startet mit der persönlichen Studiovorlage direkt im Studio.
ATLAS plant mit den gewählten Life-Fitness-Geräten und Hanteln. Die App
berücksichtigt den Wochenbedarf, die Erholung und das Zeitbudget.
Du kannst Übungen tauschen, ergänzen und die Satzzahl ändern.
Unter **Einstellungen → Training → Orte & Geräte** gibt es zwei Schalter.
„Hantelübungen im Studio“ steuert die Hanteln. Wer „Nur im Studio trainieren“
ausschaltet, kann wieder zwischen den gespeicherten Orten wählen.
Unter dem Plan steht die Wochenübersicht.
Zeit, „Vorschau“ und „Los geht’s“ bleiben unten erreichbar.

**Persönlicher Trainingsplan** — Die wichtigsten Funktionen arbeiten auch offline.

- Unter **Heute → Muskelerholung** kannst du für den Tag einzelne Muskeln oder
  ganze Bereiche schonen und wieder freigeben. Die Automatik schätzt die Belastung
  aus den letzten 72 Stunden anhand von Arbeitssätzen, Reserve, Mitbeanspruchung
  und intensivem Ausdauertraining. Die Auswahl gilt vor dem Start.
- Bei höchstens 30 Minuten bietet die App ein geeignetes Übungspaar als
  **Supersatz** an. Nach Übung A bleiben 30 Sekunden zum Wechsel, nach B
  folgt die reguläre Pause. „Getrennt weiter“ löst das Paar wieder auf.
  Siehe [Zhang et al. (2025)](https://pubmed.ncbi.nlm.nih.gov/39903375/).
- Der Plateauhinweis vergleicht mindestens vier Trainingstage über mindestens
  zwei Wochen am selben Ort bei gleicher Last, Satzzahl und Hilfsmittelnotiz.
  Er berücksichtigt Wiederholungen, Reserve und Erholung. Bei unklarer
  Tagesform oder fehlender Reserve empfiehlt er keine blinde Steigerung.
- **Fortschritt → Monatscheck** zeigt den laufenden Monat und frühere Monate
  mit Training. Erst ab drei vergleichbaren Tagen wird ein Trend bewertet.

**Übungen vorab ansehen** — „Vorschau“ öffnet die erste Übung. Tippe auf
eine Zeile, um direkt zu dieser Übung zu springen. „Zurück“ und „Weiter“
blättern durch den Plan, ohne eine Einheit zu starten. Die Anleitung zeigt
das heutige Ziel, die Ausführung, Technikhinweise, deine Notiz und ggf. ein
passendes Gerätemodell. Bewegungen lassen sich anhalten und in vier Bildern
ansehen. Beim Bearbeiten und Tauschen öffnet das Buchsymbol die Anleitung.
Über **Tagesform** kannst du den Plan vor dem Start an Schlaf, Energie,
Rücken und Muskelkater anpassen. Wer den Check-in schon bestätigt hat,
springt beim Start direkt zum Aufwärmen. Der Check-in gilt für diesen
Tag und wird beim Abschließen oder Verwerfen zurückgesetzt. Bei starker
Erschöpfung, Schonung oder Wiedereinstieg gibt es keine zusätzlichen Sätze.

**ATLAS im Training**

- **Fortschritt → Übersicht → ATLAS · Was funktioniert?** vergleicht bestätigte
  Gewichtstipps und tatsächlich eingehaltene Pausen mit dem Ergebnis im
  Folgesatz. Ein wiederholt zu großer Gewichtssprung wird zurückgestellt.
- **Heute** fragt am Folgetag nach dem unteren Rücken. Die Antwort lässt sich
  auslassen oder korrigieren. Beschwerden führen zur Schonung. Die Bilanz
  vergleicht Tage mit und ohne eine Übung. Zusammenhänge sind keine Diagnose.
- Bei wiederholtem Leistungsabfall kann ATLAS einen Satz weniger vorschlagen.
  Du entscheidest, kannst die Änderung rückgängig machen und weitere Sätze
  hinzufügen. Bei einem länger bestätigten Plateau gibt es nach Möglichkeit
  eine alternative Übung für dieselbe Muskelgruppe im Studio.
- **Fortschritt → Übersicht → Kraftziel** schätzt bei ausreichendem Verlauf
  eine Spanne für die nächsten 5 kg am selben Gerät. Die Schätzung setzt
  einen ähnlichen Trainingsverlauf voraus.
- Die **Anleitung** zeigt die beanspruchten Muskeln und einen typischen
  Technikfehler. Vor dem ersten Arbeitssatz ist ein gesprochener Hinweis
  optional. Unter dem offenen Satz kannst du pro Übung ein Bewegungstempo
  einstellen. Tonsignale sind optional. Wiederholungen trägst du selbst ein.

**Erholung im Browser** – Gehe zu **Heute → Tagesform → Apple Health · Erholung prüfen**.
Du kannst Schlaf, Ruhepuls, HRV (SDNN in Millisekunden) und gestrige
Trainingsminuten von Hand eingeben oder als Datei auswählen.
Wähle die entpackte Health-Datei `export.xml` oder einen datierten
Kurzbefehle-Auszug wie
`{"datum":"2026-03-19","schlafMin":320,"ruhepuls":58,"hrvMs":42,"aktivMinGestern":20}`
mit dem heutigen Datum. Optional enthält `verlauf` eine Liste vergangener
Tage mit denselben Feldern. Für den Vergleich je Wert zählt der Median aus
mindestens fünf Tagen der letzten 14 Tage. Vergleiche möglichst zur selben
Tageszeit. Eine einzelne niedrige HRV verändert den Plan nicht. ATLAS
schlägt eine niedrigere Energie erst bei mindestens zwei Hinweisen vor.
Die Trainingsregeln sind keine medizinische Bewertung.
Die App liest die Datei auf dem Gerät. Erst
nach deiner Bestätigung werden vorgeschlagene Check-in-Stufen übernommen.
Nur diese Stufen behandelt die App wie eine manuelle Eingabe. Die
Messwerte werden weder gespeichert noch versendet. In der
[iPhone-App mit Watch-Begleitung](iOS/README.md) kannst du die Zusammenfassung
für einen einzelnen Check-in mit deiner Zustimmung direkt über HealthKit abrufen.

**Puls und Pause** – Über **Puls** am oberen Rand der Übung kannst du auf
dem iPhone den Puls von der Uhr übernehmen. Gib frühestens 20 Sekunden später
einen zweiten Wert in derselben Pause ein und schätze deine Atmung ein.
Je nach Tagesform, Atmung und Pulsverlauf bietet sich eine längere Pause an.
Du entscheidest über **+30 s Pause**. Bei Unterstützung von Web Bluetooth ist
auch ein echter Herzfrequenzsensor möglich. Safari auf dem iPhone bietet
keinen direkten Zugriff auf die Pulsmessung der Watch. Die Werte werden
lokal für die aktuelle Pause ausgewertet und nicht ins Trainingslog geschrieben.

**Sperrbildschirm** – Tippe auf die laufende Pausenuhr oder bei einer
Zeitübung auf **Timer für Sperrbildschirm**. Richte auf dem iPhone einmal den
Kurzbefehl **Spotter Timer** mit der Aktion „Timer starten“ ein. Die Dauer
ist die Kurzbefehlseingabe in Sekunden. „Kurzbefehl öffnen“ übergibt die
verbleibenden Sekunden. Prüfe den Timer in Apple „Uhr“. Diese Uhr läuft
unabhängig weiter, auch wenn du die Spotter-Pause beendest oder änderst.
Die Anzeige im Sperrbildschirm und in der Dynamic Island steuert iOS.

**Satz von der Apple Watch** – Unter **Einstellungen → Training → Gym-Modus**
kannst du den Empfang aktivieren. Vorher findet keine Kopplung statt.
Der Kurzbefehl **Spotter Satz** nutzt „Text diktieren“ und „Inhalte von URL
abrufen“ mit POST an `/api/watch-satz` auf der eigenen Installation. In den
JSON-Anfragetext gehören genau die Textfelder `code` (geheimer Kopplungscode)
und `satz` (diktierter Text). Verwende den kopierten Code nur hier und teile
den Kurzbefehl nicht. Aktiviere „Auf Apple Watch anzeigen“. Das iPhone
braucht Internet und eine sichtbare freie Satzkarte. Der Server prüft den
Satz und überträgt Gewicht, Wiederholungen, Zeit und Nachrichtenkennung
über Supabase Realtime an einen aus dem zufälligen Code abgeleiteten Kanal.
Der Kanal ist öffentlich mit schwer erratbarem Namen. Eine erfolgreiche
Sendung garantiert keinen Empfang. Es gibt keinen nachträglichen Abruf.
Erst die Bestätigung am iPhone trägt den Satz ein. Empfang und Code kannst
du im Gym-Modus löschen. Benötigt die vorhandene Supabase-Konfiguration
mit öffentlichen Realtime-Broadcasts. Ohne diese bleibt das lokale Diktat.

**Nach dem Training** – Über **Apple Health & Fitness** am Abschluss oder
unter **Fortschritt → Verlauf** kannst du deine Zeiten prüfen und übergeben.
Richte dazu bei Bedarf **Spotter Training** in Kurzbefehle ein. Der
Kurzbefehl erhält JSON mit `start`, `ende`, `dauerSek` und `gerundet`.
Die Anleitung im Dialog zeigt die Übernahme als Krafttraining. Alternativ
gibt es eine Datei und die Zeiten zum manuellen Eintragen. Prüfe zuerst,
ob die Watch schon aufgezeichnet hat. Eine Web-App kann den Eintrag in
Health weder selbst schreiben noch kontrollieren.

**Training (`/workout`)** — folgt der Einstellung Hell oder Dunkel: Check-in
(Tagesform) → geführtes Aufwärmen → eine Übung nach der anderen (mit
animierter Phasenfigur) → Abschluss. Sätze werden lokal gepuffert eingetragen
(kein Re-Render pro Tastendruck), die Satzpause läuft unten im Dock und
rechnet aus der Uhr, und der Live-Zustand ist bei jedem Commit gerätelokal
persistiert — ein Reload oder Crash mitten im Satz kostet nichts (Resume).
Nach jedem Arbeitssatz zeigt ATLAS die eingetragenen Werte und seine
Einschätzung direkt über der Pausenuhr. Die erste Einschätzung entsteht
auch offline. Bei aktivierter Live-Begleitung kann der Server die Ansage
ergänzen. Antworten auf überholte Eingaben oder Pläne werden verworfen.

- **Erhöhen, Halten oder Senken** steht bei Übungen mit Gewicht direkt über
  der Pausenuhr und danach über der Eingabe. ATLAS nennt Gewicht und
  Wiederholungsziel. Über **Übernehmen** änderst du genau den nächsten offenen
  Satz dieser Übung. Die Vorschau und der Eintragsknopf zeigen die tatsächlich
  eingestellte Last. Mit Minus und Plus kannst du sie selbst wählen.
- **Reserve** gibt an, wie viele Wiederholungen noch möglich gewesen wären.
  Für eine Steigerung im nächsten Satz müssen das obere Wiederholungsziel
  und mindestens drei Wiederholungen in Reserve erreicht sein. ATLAS beachtet
  die Stufen der Maschine bzw. der Hantel und empfiehlt höchstens zehn Prozent
  mehr. Bei null Reserve schlägt ATLAS nach Möglichkeit eine leichtere Stufe
  vor. Nach dem letzten Satz zeigt **Nächstes Mal** eine Einschätzung aus
  der ganzen Übung. Die Tagesform beim nächsten Start kann sie ändern.
- **Korrigieren** öffnet den eben eingetragenen Satz. Den Stift gibt es
  auch an früheren Einträgen und unter **Fortschritt → Verlauf**. Erst beim
  Speichern übernimmt ATLAS die neuen Werte. Nach dem Entfernen eines
  Eintrags im laufenden Training ist der Platz für den Satz wieder offen.
  Bei einer Änderung im Verlauf werden betroffene Auswertungen erneuert.
- **+ Übung** öffnet im laufenden Training die passende Geräteauswahl.
  ATLAS schlägt anhand der bereits belasteten Muskeln und der letzten
  Leistung einen Umfang vor. Nach der Bestätigung kommt die Übung ans Ende.
  Die aktuelle Station und die laufende Pause bleiben erhalten.

- **Belegt** steht am Übungsnamen und während der Pause neben der Uhr.
  In der Pause gilt der Knopf für die nächste angezeigte Station. Prüfe
  den Vorschlag und tippe auf **Reihenfolge ändern**. Die Pause läuft weiter,
  die offene Station bleibt vorgemerkt und deine Sätze bleiben auch nach
  dem Neuladen erhalten. Gibt es keine passende offene Station, kann eine
  noch nicht begonnene Übung bei verfügbarer Alternative getauscht werden.
- **Noch ein Satz** ergänzt nach dem letzten Arbeitssatz einen offenen
  Satz mit dem zuletzt verwendeten Gewicht. Tippe während der Pause auf
  **+ 1 Satz** oder danach auf **Noch ein Satz**. Die Pause läuft weiter.
  Die Dauer ist eine Planungshilfe. Zusätzliche Sätze verlängern die Einheit
  ohne Zeitwarnung. Das gilt für Kraft- und Halteübungen bis sechs
  Arbeitssätze je Übung, ausgenommen Krafttests.
- **Rücken-Stabi** ist ein freiwilliger Abschluss auf der Matte. Wähle bei
  „Zum Abschluss“ die aktuelle Rückenampel. Bei „Gut“ und schmerzfreier
  Bewegung kannst du je eine Runde Dead Bug und Bird Dog anschließen.
  Die App berücksichtigt Schonung, bereits beanspruchten Rumpf und
  deaktivierte Übungen. Überspringen und „Stopp bei Beschwerden“ sind
  jederzeit möglich. Der Verlauf zeigt die Wiederholungen pro Seite
  getrennt von Kraftsätzen und Rekorden.
- **Gerät einstellen** speichert Sitz, Lehne, Griff, Bewegungsradius
  und Notiz pro Studio, Life-Fitness-Modell und Übung.
- **Persönlicher Satzvergleich** prüft bei wenig verbleibender Kraft, ob
  die Wiederholungen bei gleichem Gewicht stärker als üblich sinken.
  Dafür braucht ATLAS mindestens drei vergleichbare Tage. Wenn es passt,
  lassen sich Gewicht und 30 Sekunden zusätzliche Pause getrennt wählen.
  Nach Extras kann ATLAS bei der gleichen Muskelgruppe eine Kürzung um
  einen Satz anbieten. Beim Abschluss siehst du die voraussichtliche Erholung.
- **Eingaben prüfen** fragt bei auffälligen Gewichten und Wiederholungen
  vor der Übernahme nach. Der gebogene Pfeil in der Pause nimmt den
  letzten Satz zurück. Fünf Sekunden lang kannst du ihn wiederherstellen.
  Auch bei Korrekturen, Übernahmen des vorgeschlagenen Gewichts und
  Ergänzungen bietet die App „Rückgängig“ für den letzten Schritt an.
  Eine weitere Änderung beendet diese Möglichkeit.
- **Satz diktieren** öffnet ein Feld für die Tastatureingabe oder das
  Diktat des Betriebssystems. In unterstützten Browsern kannst du mit
  „Jetzt sprechen“ einmalig die deutsche Spracherkennung starten. Dafür
  kann dein Browser nach Mikrofonzugriff fragen und eine Aufnahme an
  seinen Sprachdienst senden. Sprich etwa „Zehn Wiederholungen mit
  60 Kilo“. Erst nach deiner Bestätigung werden die Zahlen übernommen.
- **Aufbauziele** unter Fortschritt → Muskeln priorisieren bis zu zwei
  Muskelgruppen. Direkte Sätze zählen voll, indirekte zur Hälfte. Der
  Monatscheck vergleicht Umfang und Leistung je Muskelgruppe mit dem
  vorherigen Zeitraum. Daraus lässt sich kein Muskelwachstum messen.
- **Satzpausen** werden vom Satzeintrag bis „Pause beenden“ gemessen
  und beim Folgesatz derselben Übung festgehalten. Bei mindestens sechs
  vergleichbaren Trainingstagen mit unterschiedlicher Pausenlänge kann
  der Trainer testweise 15 oder 30 Sekunden ergänzen. Ein gleichzeitiger
  Leistungsanstieg belegt keine Ursache. Bei Supersätzen und
  Schonung bleibt die reguläre Pause. Alte Pausenzeiten werden nicht geschätzt.

**ATLAS (`/coach`)** — Missions-Status, Tages-Direktive, Wochen-Rückblick
(deterministisch sofort, ATLAS-Fassung gestreamt) und der Chat mit
persistiertem Verlauf — Antworten rendern strukturiert
(Beobachtung/Einschätzung/Plan).

**Katalog (`/uebungen`)** zeigt im Studiomodus die passende Auswahl mit den
Filtern Gesamt, Geräte und Hanteln. Filtere nach Muster und Muskel oder suche
nach einem Modell. Unter **Einstellungen → Training → Orte & Geräte → Life Fitness**
kannst du aus 147 bebilderten Geräten und Stationen wählen. Die
[Studiovorlage mit 38 Modellen](docs/life-fitness.md) lässt sich jederzeit
anpassen. In der freien Ortswahl kannst du auch eigene Übungen anlegen.

**Fortschritt (`/fortschritt`)** — vier Register: Übersicht (Level, Phase,
Rekorde, Volumen je Woche, Verläufe je Übung als Liste mit Mini-Kurve), Verlauf
(Timeline für Kraft **und** Ausdauer inkl. Strava-Importe, jede Einheit mit
Mini-Phasenband), Körper (Gewicht, Bauchumfang, Vorher/Nachher-Fotos) und
Muskeln (Wochenarbeit in vier Blaustufen).

**Kraftziel festlegen** in der Übersicht berücksichtigt den Trainingsort,
die Wiederholungen und die Gewichtsstufe. Ab vier vergleichbaren Tagen
über mindestens drei Wochen kann ein steigender Verlauf ein Zeitfenster
liefern. Meilensteine zeigen erreichte Leistungen. Unter **Muskeln** siehst
du die Leistungsentwicklung je Hauptmuskel anhand der jeweiligen Übungen.
Daraus lässt sich keine Veränderung der Muskelmasse ablesen.

**Fotovergleich** unter Körper bevorzugt Aufnahmen derselben Ansicht.
Start, etwa vier Wochen und das letzte Paar sind wählbar. Der tatsächliche
Abstand steht unter dem Bild. Über A und B lässt sich die Auswahl ändern.
Fotos werden erst beim Eintragen gespeichert und bei Anmeldung synchronisiert.

## Weitere Features

- **Bewegungsbilder** — Alle 157 mitgelieferten Übungen und 24 Aufwärmübungen
  zeigen einen Bewegungsablauf. Bei Life Fitness siehst du das Originalfoto
  mit Modellnummer und eine Illustration der Ausführung. Das Foto lässt sich
  vergrößern. Bei mehreren passenden Geräten blätterst du mit dem Pfeil durch
  die Modelle. Die Animation gilt je Übung. Die vier Haltepunkte, Pause
  und Wiedergabe funktionieren auch mit reduzierter Bewegung und offline.
  Siehe `public/bewegung/README.md`.
- **Steigerung** — doppelte Progression: Gewicht hoch, sobald alle Sätze die
  obere Wiederholungsgrenze schaffen und mindestens 1 in Reserve bleibt (oder
  bei 3 in Reserve). Entlastungs- und Test-Einheiten sind kein Ausgangswert.
  Nach 14 Tagen Lücke ruhig einsteigen, nach 28 Tagen 10 % leichter.
- **RIR-Autoregulation** — Gewichtsempfehlung aus Reps-in-Reserve; Tagesform
  (Check-in + Sprungtest) skaliert Last und Satzzahl.
- **Rücken-Intelligenz** — Ampel nach jeder Einheit; „rot" erzwingt
  rückenschonende Auswahl, 2× rot → Arzt-Hinweis; Rücken-Reset-Einheit.
- **Automatische Aufwärmsätze** (40 %/65 %) bei der ersten Übung je Muskel +
  geführtes Aufwärm-Programm.
- **Satzpause** — Grundübungen 2:00, sonst 1:30; läuft aus der Uhr und stimmt
  auch nach Sperre oder Neuladen.
- **Gym-Modus** — Unter **Einstellungen → Training** kannst du die
  Lautstärke wählen und den Countdown probehören. Die Hörprobe läuft als
  lokaler Audioclip ohne Sprachansagen und ohne Ansteuerung von Spotify.
  Ihre Anzeige folgt der Wiedergabe. Ein Wechsel der Lautstärke startet
  eine laufende Probe neu. Das Betriebssystem kann dabei Musik pausieren.
  Bei ausbleibendem Ton die Medienlautstärke und den Bluetooth-Ausgang prüfen.
  Standardmäßig verwenden die Trainingstöne Web Audio. Dafür am iPhone
  den Stummmodus ausschalten. Optional lässt sich „Endton über Medienplayer“
  aktivieren. Der Endton kann Spotify unterbrechen. Unterstützte Geräte
  bieten zusätzlich „Vibration im Training“ an. Safari auf dem iPhone
  unterstützt die Web-Vibration nicht. Ein gelber Rahmen markiert
  den Ablauf des Countdowns. Drei ansteigende
  Doppeltöne kündigen das Ende von Pause, Haltezeit und Ausdauer an.
  Drei fallende Töne markieren das Ziel. Einträge bestätigst du selbst.
  Optional lässt sich unter **Dienste → Spotify** die Musik für den
  Countdown absenken. Premium und ein steuerbares Gerät sind erforderlich.
  Nach eigenen Änderungen oder einem Gerätewechsel hebt die App den Pegel
  nicht an. Netzverlust oder Abbruch können die Wiederherstellung verhindern.
- **Gewichtsstufe je Ort** — In der Life-Fitness-Vorlage sind die Maschinen
  auf 2,5 kg eingestellt. Hanteln folgen ihrer eigenen Gewichtsstufe.
- **ATLAS-Server-API** (`/api/atlas/*`) — session (Plan), set (Reaktion auf
  einen Satz), debrief, chat, briefing (Textströme), status (Stand und
  Selbsttest). Ein gemeinsamer Aufruf (`lib/atlas/call.ts`), gecachtes
  System-Präfix, strukturierte Ausgabe, Server-Sanitizer, Minuten-Limits,
  zuschaltbarer Zugangscode. Siehe „ATLAS“ unten.
- **Ohne Netz** — der Service Worker lädt beim Installieren alle Hauptseiten
  und den ganzen Code des Builds vor; im Studio braucht die App kein Netz.
  Ein Update wartet, bis das Training gespeichert ist (siehe unten).
- **Cloud-Sync** — optionaler Login (Supabase). Dieses Gerät ist die
  Wahrheit, die Cloud die Sicherung; der Live-Trainingszustand synct bewusst
  NICHT (gerätelokal).
- **Export/Import** als JSON, ohne die Zugänge zu Strava und Spotify;
  einspielen als „Ergänzen“ oder „Ersetzen“.

## ATLAS

| Aufgabe | Modell | Nachdenken (`effort`) |
|---|---|---|
| Plan, Chat, Wochen-Rückblick | `claude-fable-5-2` | mittel |
| Auswertung nach der Einheit | `claude-fable-5-2` | wenig |
| Reaktion auf einen Satz | `claude-sonnet-5-5` | wenig |
| Ersatz, wenn ein Modell die Anfrage nicht annimmt | `claude-opus-5-5` | wie die Aufgabe |

Zuordnung und Grenzen stehen in `lib/atlas/models.ts`, der eine Weg zu Claude
in `lib/atlas/call.ts`:

- Strukturierte Antworten (Plan, Satz-Reaktion) über `output_config.format`
  mit den Schemas aus `lib/atlas/session-tool.ts` und `live-tool.ts`. Einen
  erzwungenen Tool-Aufruf (`tool_choice`) weisen diese Modelle ab, ebenso
  `thinking`, `temperature` und ein vorgeschriebenes Antwort-Präfix.
- Jede Antwort wird auf ihren Endegrund geprüft: Ablehnung und abgeschnittene
  Antwort sind Fehler, kein Ergebnis. Bei einer Ablehnung aus
  Sicherheitsgründen antwortet serverseitig ein anderes Modell
  (`fallbacks: "default"`).
- Nimmt ein Modell die Anfrage gar nicht an (400, 403, 404), geht sie einmal an
  das Ersatzmodell. Fable 5.2 verlangt im Anthropic-Konto 30 Tage
  Datenaufbewahrung und antwortet sonst mit 400. Ist das Guthaben im
  Anthropic-Konto aufgebraucht, sagt die App genau das („ATLAS pausiert“) und
  fragt kein Ersatzmodell, denn das Guthaben gilt für alle Modelle. ATLAS plant
  erst ab fünf wählbaren Übungen am Ort; darunter nennt Heute die Zahlen
  (aktiv, im Katalog ausgeblendet) statt „nicht eingerichtet“, und der Katalog
  bietet „Alle einblenden“ mit Rückgängig.
- Textströme enden mit einer Statuszeile (`lib/atlas/fehler.ts`). Ein
  Fehlersatz steht nie im Text und damit nie im gespeicherten Chat.
- Jeder Aufruf schreibt eine Zeile ins Server-Protokoll (`[atlas]`): Aufgabe,
  Modell, Dauer, Token, Cache-Treffer. Keine Inhalte.

Prüfen: `npm run pruefe:atlas` stellt die Schnittstelle lokal nach (kein
Schlüssel, keine Kosten). Gegen die echte Schnittstelle prüft „ATLAS testen“
unter Einstellungen → Training: zwei kleinste Anfragen, die zeigen, welches
Modell antwortet, wie schnell, und woran es sonst hängt.

## Ohne Netz und ohne Datenverlust

**Service Worker.** `/sw.js` entsteht beim Bauen: `app/sw.js/route.ts` stellt
vor die Logik (`worker.js`) die Liste aller Skripte, Styles, Schriften und
Bilder (Geräte, Bewegungen, Momente) des Builds samt Fingerabdruck. Bei Updates
übernimmt die App Bilder aus dem letzten Cache, wenn ihre SHA-256-Prüfsumme
mit der neuen Version übereinstimmt. Der Worker lädt beim Installieren
diese Liste und die sechs Hauptseiten vor; fehlt etwas, bleibt der bisherige
Worker im Amt. Seitenaufrufe gehen zuerst ins Netz, höchstens 3 s, dann kommt
die vorgeladene Seite; `/api/` fasst der Worker nie an. Ein neuer Build
wartet, bis die Seite ihn freigibt, und das tut sie nie in `/workout`
(`components/pwa/ServiceWorkerRegister.tsx`). Von Hand zu pflegen ist nichts.

**Daten** (`lib/storage.ts`). localStorage ist der Speicher der App.

- Schreiben meldet Erfolg. Die laufende Einheit wird erst weggeräumt, wenn
  sie wirklich im Verlauf steht; ist der Speicher voll, sagt die App das.
- Vom Verlauf und den Körperwerten bleibt die Fassung vor der ersten Änderung
  des Tages als Sicherung (`…-sicherung`), zurückzuholen unter Einstellungen
  → Daten. Unlesbare Werte werden beiseitegelegt (`…-defekt`), nicht gelöscht.
- Eine Einheit, die vor mehr als sechs Stunden begann und in der Sätze
  stehen, verschwindet nicht mehr: Heute fragt „speichern oder verwerfen“.
- Cloud: Beim ersten Anmelden mit einem Konto wird zusammengeführt
  (`lib/merge.ts`). Danach wird nichts mehr still zurückgeholt, sonst käme
  Gelöschtes wieder; was ohne Netz geändert wurde, wird nachgereicht.
- „Alle Daten löschen“ löscht alles auf dem Gerät und in der Cloud; die App
  startet danach wie neu.

Nachweis: `npm run pruefe:offline` und `npm run pruefe:daten`.

## Sicherheit

- Der Anthropic-Schlüssel liegt nur auf dem Server. Mit `ATLAS_ZUGANGSCODE`
  nimmt der Server ATLAS-Anfragen nur mit diesem Code an.
- Jede Antwort trägt Sicherheits-Header (`next.config.mjs`): kein Erraten des
  Dateityps, keine Einbettung in fremde Seiten, fremde Adressen erfahren nur
  die Herkunft. Standort, Zahlung und USB sind abgeschaltet. Nur die
  Dokumente für Heute und Training erlauben dem eigenen Ursprung eine
  Mikrofonanfrage. Das Diktat startet nur nach ausdrücklichem Tippen im
  Training. Fortschrittsfotos nutzen die Kamera. HTTPS erzwingt Vercel. Eine vollständige
  Content-Security-Policy gibt es bewusst nicht: sie verlangte eine Kennung je
  Antwort, dann wäre keine Seite mehr statisch und ließe sich nicht für das
  Training ohne Netz vorladen.
- Der Export enthält keine Zugänge zu Strava und Spotify.

## Design

„spotter“ — der Kumpel an der Bank: Weiß und Tinte, Elektroblau für
Aktionen und Daten, Signalorange für Rekorde, Sonnengelb für Sticker. Karten
und Knöpfe tragen einen dicken Tinte-Rand (2,5 px) und einen harten
Versatz-Schatten; Etiketten sind leicht gedrehte Sticker; Körperregionen sind
kleine Kacheln (Beine Orange, Druck Blau, Zug Gelb, Rumpf Weiß). ATLAS spricht
in Sprechblasen. Schriften: Bricolage Grotesque (Titel, Zahlen, Knöpfe) und
Onest (Text). Hell ist der Grundzustand, Dunkel folgt der Einstellung. Das
App-Zeichen ist eine Sprechblase mit Hantel auf Blau; beim Kaltstart läuft ein
blaues Startbild mit Sticker (abschaltbar unter Einstellungen · Darstellung).
Nach einem Rekord wird die Fläche orange und die PR-Karte springt auf.
Verbindliche Tokens, Rezepte und Regeln: `.claude/skills/ui-style/SKILL.md`.

## Stack

Next.js 15.5 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS v3 ·
Framer Motion · @anthropic-ai/sdk. Persistenz über `localStorage`,
abstrahiert in `lib/storage.ts` (Supabase-Spiegel optional).

## Entwicklung

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # Produktions-Build
npm test         # Unit-Tests der Trainingslogik (tests/, node:test über tsx)
npm run smoke    # End-to-End-Smoke gegen den Build (ohne API-Key = Fallback-Pfade)
npm run pruefe:training   # misst im Fokus-Modus, was Strings nicht hergeben
npm run pruefe:trainer    # Wochenziel, Erholung, Plateau, Supersatz und Monatscheck
npm run pruefe:rueckenstabi  # Rückenampel, Animation, Stopp und separater Verlauf
npm run pruefe:folgeplan     # Zusätzliche Sätze, Kürzung und Rücknahme
npm run pruefe:satzvergleich # Persönlicher Vergleich, Gewicht und Pause
npm run pruefe:geraetewerte  # Modell und Geräteeinstellungen
npm run pruefe:eingabeschutz # Ausreißer bei Diktat, Satzeintrag und Korrektur
npm run pruefe:muskelziel    # Prioritäten und Monatsvergleich
npm run pruefe:starttempo    # Anzahl der Anfragen und Zeit bis zum Check-in
npm run pruefe:geraete    # Modellfotos, Bewegung, Zeitgerät, Diktat und Web Audio
npm run pruefe:tagesform  # Check-in, Health-Datei und Vorschau
npm run pruefe:puls       # manuelle Pulswerte und simulierter Sensor
npm run pruefe:systemtimer # Timer-Übergabe, Änderung und Ablauf
npm run pruefe:fitnesstransfer # Trainingszeiten und Schutz vor Doppelaufruf
npm run pruefe:besetzt    # Reihenfolge, Wiederaufnahme und Rückkehr
npm run pruefe:zusatzsatz # freiwillige Sätze, laufende Pause, Neuladen und Abschluss
npm run pruefe:satzfeedback # ATLAS, Gewichtsübernahme und Korrekturen bei laufender Pause
npm run pruefe:ergaenzung # Übung während der Pause ergänzen, ATLAS zur neuen Übung
npm run pruefe:verlauf-korrektur # gespeicherte Sätze berichtigen und Auswertungen erneuern
npm run pruefe:lernpausen # angepasste und gemessene Satzpausen
npm run pruefe:kraftziel  # Prognose, Meilenstein, Gerätewechsel und Muskeltrends
npm run pruefe:fotos      # lokale Entwürfe, Blickwinkel und Vergleich
npm run pruefe:zeit       # zählt ATLAS-Anfragen beim Umstellen der Trainingszeit
npm run pruefe:ort        # Ortswahl Zuhause/Studio: Frage, Umschalten, Geräte
npm run pruefe:offline    # ohne Netz: Seiten, Training, Neuladen, Update wartet im Training
npm run pruefe:daten      # Speichern, liegengebliebene Einheit, Löschen, Export/Import, Strava
npm run pruefe:atlas      # ATLAS-Routen gegen eine nachgestellte Schnittstelle (kein Schlüssel nötig)
npm run pruefe:bedienung  # jedes Bedienelement benannt und mindestens 44 px, Meldungen, Offline, Gewichtsstufe je Ort
npm run tempo             # Rechenzeit mit 150 Einheiten im Verlauf, mit Grenzen
npm run pruefe            # alle Prüfungen nacheinander (Ports 3197–3199, 3272, 3281, 3295–3299)
npm run fotos -- --klein  # Bildschirmfotos nach .fotos/, mit --klein auch 375 × 667
npm run messen            # wo Start-, Satz- und ATLAS-Eingabe liegen (JSON)
npm run kontrast          # WCAG-Kontrast der Farb-Tokens, hell und dunkel
npm run pruefe:tokens     # Fundstellen alter Token-Namen (Look-Wechsel)
```

Bei GitHub läuft für jeden Pull Request und jeden Stand des
Produktions-Branches `.github/workflows/pruefung.yml`: Lint, Typen,
Unit-Tests, Build, Kontrast und Token-Namen. Die Prüfungen im Browser
(`npm run pruefe`) laufen lokal vor jedem Push; sie messen Zeiten, und die
schwanken auf den geteilten Rechnern von GitHub zu stark.

## Umgebungsvariablen

Siehe `.env.local.example`. Für ATLAS' KI wird `ANTHROPIC_API_KEY`
**serverseitig** benötigt (lokal in `.env.local`, in Produktion in den
Vercel-Projekt-Einstellungen). Der Schlüssel verlässt nie den Server. Ohne
Schlüssel läuft die App vollständig über die deterministischen Fallbacks
(Basis-Planer, Live-Zeilen, Debrief).

Für Cloud-Sync werden `NEXT_PUBLIC_SUPABASE_URL` und
`NEXT_PUBLIC_SUPABASE_ANON_KEY` gesetzt und das SQL aus
[`supabase/SETUP.md`](supabase/SETUP.md) eingespielt (Tabelle `app_state` mit
Row-Level-Security pro Nutzer, privater Bucket für die Fortschrittsfotos).
Ohne Konfiguration bleiben die Daten lokal.

### Anmeldung ohne Mail-Limit

Der **eingebaute Supabase-Mailer hat eine harte Stundenrate** (eine Handvoll
Mails, projektweit). Das ist eine Projekt-Einstellung, keine Code-Frage — im
Repo lässt sie sich nicht ändern. Die App umgeht sie deshalb: Anmelden **und**
Kontoanlegen laufen über E-Mail + Passwort und brauchen gar keine Mail. Die
Anmelde-Mail bleibt nur als Notausgang. Damit der auch in der App auf dem
Home-Bildschirm funktioniert, sollte die Mail einen Code statt eines Links
enthalten (Vorlage umstellen: `supabase/SETUP.md`, Abschnitt D). Kommt doch ein
Link, nimmt das Code-Feld auch den kopierten Link und meldet direkt in der App
an (`lib/anmeldung.ts`).

Damit das Anlegen wirklich mailfrei durchläuft, müssen im Supabase-Projekt zwei
Auth-Schalter stehen. Die Befehle dafür — und das SQL für Tabelle und
Foto-Bucket — stehen zum Kopieren in **[`supabase/SETUP.md`](supabase/SETUP.md)**.

## Struktur

- `app/` — Seiten: Heute (`/`), Training (`/workout`), ATLAS (`/coach`),
  Katalog (`/uebungen`), Fortschritt, Einstellungen + `api/atlas/*`
- `components/session/` — der Fokus-Stepper (Runner, Übungsansicht, Pause,
  ATLAS-Panel, Übersicht, Abschluss)
- `components/phasen/` — Phasenfiguren (freeze/zoetrop/marey) + Myologie;
  `components/ui/Phasenband.tsx` — der Filmstreifen der Einheit
- `components/` — Home-, Coach-, Fortschritts- und UI-Komponenten
- `lib/` — Session-Modell (`session-model`, `session-fallback`,
  `active-session`), ATLAS (`atlas/*`), Übungskatalog, Progression (RIR),
  Volumen/Trainer-Engine, Einheiten-Nummern (`platte.ts`), Storage
- `tests/` — Unit-Tests der Logik; `scripts/` — Prüfungen im Browser, Fotos,
  Kontrast

Regeln, die mehrere Bildschirme teilen, stehen je an einer Stelle:
Wochenanfang (Montag) und Tag/Woche in Millisekunden in `lib/zeit.ts`, das
persönliche Wochenziel in `lib/wochenziel.ts`, die
Entlastungswoche (sieben Tage, 60 % Last, ein Satz weniger) in
`lib/periodization.ts`, Satzpause und Zeitmodell in `lib/session-time.ts`,
Steigerung und Trainingslücke in `lib/progression.ts`, die Gewichtsstufe je Ort
in `lib/orte.ts`.

Das Startziel liegt bei drei Krafttagen. Aus den vier abgeschlossenen
Vorwochen zählt der gerundete Median der regulären Krafttage pro aktiver Woche
(mindestens zwei solche Wochen, höchstens sechs Tage als Ziel). Weichen
zwei einzelne Wochen um mehr als einen Tag voneinander ab, gilt der niedrigere
Wert. Zwei volle Wochen ohne Training unterbrechen die Reihe. Für den
Wiedereinstieg beginnt das Ziel bei einem Krafttag. Bei ein oder zwei
Krafttagen ist Ganzkörpertraining die erste Wahl. Ab vier Tagen kann der
Trainer Ober- und Unterkörper abwechseln. Diese Schwellen sind Planungsregeln.

Die Entlastung ist ein freiwilliges Angebot. Dafür müssen in den letzten
drei Siebentagesabschnitten jeweils mindestens drei verschiedene Krafttage
liegen. Sieben volle Tage ohne Krafttraining unterbrechen den Verlauf. Ein
Krafttag braucht einen Arbeitssatz mit Wiederholungen oder Haltezeit.
Aufwärmen, Minutenblöcke, Rücken-Reset und Entlastung zählen nicht.

Zusätzlich müssen in den jüngsten sieben Tagen mindestens zwei Krafttage
mit niedriger Tagesform vorliegen. Alternativ zählen mindestens 30 % mehr
Arbeitssätze als im Mittel der beiden Vorwochen zusammen mit mindestens
zwei Tagen mit jeweils zwei oder mehr Sätzen bei RIR 0–1. Das sind
App-Heuristiken. Erst die Bestätigung aktiviert die leichtere Woche. Danach
müssen erneut drei Wochen Training vergehen. Siehe `tests/entlastung.test.ts`.

Daten-Schlüssel: `wilhelm-training-{log,equip,custom,body,cardio,cardio-hidden,
disabled,gyms,settings,exercise-videos,warmup-videos,exercise-notes,mission,
jumps,today,chat,rapport}` (synct) und `wilhelm-training-active` (bewusst nur
lokal — der Live-Zustand einer laufenden Einheit). Dazu nur lokal:
`…-sicherung`, `…-sicherung-tag`, `…-defekt` und die Vermerke
`…-cloud-{offen,konto,leeren}`. „Alle Daten löschen“ entfernt alles mit dem
Präfix `wilhelm-training-`.
