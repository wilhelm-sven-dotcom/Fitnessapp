# Life Fitness im Studio

## Auswahl und Training

Die persönliche Vorlage startet mit **Nur im Studio trainieren**. Andere
Orte und ihr Verlauf bleiben gespeichert. Wer den Schalter unter
**Einstellungen → Training → Orte & Geräte** ausschaltet, kann sie wieder
auswählen. Offene Arbeitssätze aus früheren Trainings lassen sich vor dem
nächsten Start unter ihrem ursprünglichen Ort speichern.

**Hantelübungen im Studio** ergänzt Kurz- und Langhanteln mit Bank.
Der Katalog trennt Geräte und Hanteln. Übungen an der Scottbank und der
Schulterdrückbank benötigen zusätzlich das jeweils passende Modell.
Maschinen haben eine eigene Gewichtsstufe von 2,5 kg. Für Hanteln gilt
die bisherige Ortsstufe, die du separat ändern kannst. Bei zwei Kurzhanteln
trägst du das Gewicht je Hantel ein.

1. Öffne **Einstellungen → Training → Orte & Geräte**. In der freien
   Ortswahl wählst du zuerst den gewünschten Ort aus.
2. Tippe auf **Life Fitness**. Suche nach Nummer, Name oder Modellcode.
   Ein Tipp auf die Karte setzt den Haken. Die Lupe zeigt das Foto groß
   und öffnet auf Wunsch die Herstellerseite.
3. **Nummern einfügen** liest eine Liste wie `LF1: 001, 011, 039`. Dort
   kannst du auch **Studiovorlage laden (38)** wählen. Die Liste ersetzt
   die aktuelle Modellauswahl im Entwurf. Die App entfernt pauschale
   Geräte, wenn konkrete Modelle deren Funktionen abdecken. Mit **Nur
   Life Fitness** enthält der Ort ausschließlich die gewählten Modelle.
4. **Speichern** übernimmt die Ausstattung für diesen Ort. Andere Orte und
   der Trainingsverlauf bleiben erhalten. Eine bereits bearbeitete Einheit
   kannst du auf der Heute-Seite ausdrücklich neu zusammenstellen lassen.

Beim ersten Laden des Updates erhält der vordefinierte Ort „Studio“ den
Modus **Nur Life Fitness**. Eine vorhandene Modellauswahl bleibt bestehen.
Bei einer bisherigen Ausstattung ohne Modelle greift die Vorlage mit
38 Stationen. Eine frühere ausdrückliche Abwahl, andere Orte, laufende
Einheiten und gespeicherte Protokolle bleiben erhalten. Die Vorlage enthält
20 Insignia-Geräte, eine Plate-Loaded-Beinpresse, sechs PWR-Play-Stationen,
sieben Bänke und Stationen sowie vier Ausdauergeräte. Ein persönlicher Link
mit dem Fragment `/settings#lf1=Studiobezeichnung` zeigt die Vorlage an.
Erst **Studio übernehmen** setzt die 38 Modelle und den gewählten Namen.

Ohne Hanteln ergeben sich für diese Vorlage 24
Kraftbewegungen mit insgesamt 36 Varianten. Im Katalog am Ort zeigt
**12 Varianten anzeigen** die weiteren Ausführungen. Die Suche findet
auch eingeklappte Varianten anhand ihrer Nummer. Im Trainingsplan
belegen z. B. die Beinpressen 001 und 047 zusammen einen Platz. Über
**Tauschen** wechselst du vor dem ersten Arbeitssatz zwischen beiden.
Bei der nächsten Planung bevorzugt die App die zuletzt an diesem Ort
trainierte Variante. Beide behalten ihre eigenen Gewichte.

## Frühere Sätze

**Einstellungen → Training → Orte & Geräte → Deine bisherigen Sätze** zeigt
die Zuordnung je Übung. Die App liest die bestehenden Protokolle bei jedem
Aufruf. Wochenvolumen, Rekorde und die Anzahl der Einheiten erhöhen sich
durch die Umstellung nicht. Bei gleicher Übung bleibt der Verlauf direkt
verfügbar. Unter **Katalog → Übung → Verlauf** sind auch übernommene Sätze
an ähnlichen Stationen sichtbar.

| Frühere Übung | Zuordnung in der Vorlage |
| --- | --- |
| Beinpresse, Beinstrecker, Brustpresse und weitere identische Übungen | Bisherige Übungs-ID und Gewichte bleiben erhalten. |
| Rudermaschine | 069 · Rudern am Kabel, sitzend |
| Wadenheben sitzend | 005 · Wadenpresse |
| Hack-Squat | Kein entsprechendes Modell in der Auswahl. Die Sätze bleiben im Logbuch. |

Bei einer anderen Mechanik gelten die alten Lasten nur als Vergleich.
Gewichtsvorschläge und Rekorde beginnen dort mit der neuen Station.
Sehr alte Maschinensätze ohne Ortsangabe zeigt die Übersicht beim
vordefinierten Studio. Einträge mit einem anderen Ort bleiben getrennt.

## Persönliche Planung

Unter **Einstellungen → Training → Profil · über mich → Muskeln im Fokus**
kannst du bis zu zwei Muskelgruppen vorziehen. Der Basisplan gibt ihnen
Vorrang, wenn ihr Wochenziel noch offen ist und sie in den letzten
48 Stunden keine direkten Arbeitssätze hatten. Der Muskelbedarf berücksichtigt
alle Trainingsorte. Der Vergleich der Maschinengewichte verwendet dagegen
die Orts-ID und die konkrete Übung. Bei alten Einträgen ohne Orts-ID
berücksichtigt die App auch frühere Namen des Studios. Beim Umbenennen
bleibt der Name im ursprünglichen Protokoll erhalten.

Für freie Übungen kannst du einen anderen Ort wählen. **Heute → Bearbeiten → Übung hinzufügen** bietet
auch Laufband, Crosstrainer, Treppensteiger und Ergometer an. Die Dauer
trägst du im Training in Minuten ein.

## Herstellerquellen

Der Katalog wurde im Dezember 2026 mit der [deutschen Produktübersicht](https://www.lifefitness.com/de-de/produkte)
und den Produktseiten von Life Fitness abgeglichen. Die einzelnen
Herstellerlinks stehen in [lib/life-fitness.ts](../lib/life-fitness.ts)
und in den Gerätedetails. Erfasst sind auch separat wählbare Module und
Home-Gym-Modelle. Andere Marken, etwa Hammer Strength und Cybex, sowie
Konsolen, Zubehör, reine Ablagen und als eingestellt gekennzeichnete
Produkte sind ausgenommen. Regionale Verfügbarkeit und Lieferbarkeit können
abweichen. Der Katalog ist eine Momentaufnahme.

- [Insignia](https://www.lifefitness.com/de-de/produkte/strength-training/steckgewichten/insignia-series)
  und [Axiom](https://www.lifefitness.com/de-de/produkte/strength-training/steckgewichten/axiom-series)
- [Life Fitness Plate Loaded](https://www.lifefitness.com/de-de/produkte/strength-training/stationen-mit-gewichtsscheiben/life-fitness-plate-loaded)
  und [Bänke](https://www.lifefitness.com/de-de/produkte/strength-training/benches)
- [Kabelzüge und Functional Trainer](https://www.lifefitness.com/de-de/produkte/strength-training/cable-machines-functional-trainers)
  einschließlich [PWR Play](https://www.lifefitness.com/de-de/produkte/strength-training/cable-machines-functional-trainers/pwr-play)
- [Ausdauergeräte](https://www.lifefitness.com/de-de/produkte/cardio)
- Ergänzend im US-Katalog [Plate Loaded Biceps Curl](https://www.lifefitness.com/en-us/catalog/strength-training/plate-loaded/life-fitness-biceps-curl)
  und [PRO1000](https://www.lifefitness.com/en-us/catalog/cardio/bikes-indoor-cycles/pro1000-seated-upper-body)

Produktfotos © Life Fitness. Die Bilder stammen von den jeweiligen
Herstellerseiten. Für OP-RW wurde die [US-Seite des Modells](https://www.lifefitness.com/en-us/catalog/strength-training/selectorized/axiom-series-seated-row)
verwendet. Eine Lizenz zur öffentlichen Weiterverbreitung wurde nicht geprüft.

## Pflege

- Die dreistelligen LF1-Nummern folgen der Reihenfolge von `LIFE_FITNESS`.
  Neue Modelle hinten anhängen. Die ersten 147 Positionen bleiben fest.
  Gespeichert wird pro Ort die beständige Modell-ID, etwa `lf:ss-lp`.
- `ortFunktionen` leitet die verfügbaren Funktionen ab. `erfuellt` prüft
  zusätzlich die jeweilige Übung, etwa den Winkel der Bank oder den
  benötigten Kabelzug. Diese Zuordnung ist eine Trainingshilfe der App.
  Ein Modell kann mehrere Übungen ermöglichen. Bei einer gemeinsamen Übung
  nennt die Anleitung die dafür passenden Modelle.
- `public/geraete/life-fitness/` enthält die lokalen WebP-Fotos. Der Service
  Worker lädt sie bei der Installation vor. `npm test` prüft die Zuordnung,
  `npm run pruefe:ort` und `npm run pruefe:offline` prüfen den gebauten Stand
  im Browser.
