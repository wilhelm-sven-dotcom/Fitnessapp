# Life Fitness im Studio

## Auswahl und Training

1. Öffne **Einstellungen → Training → Orte & Geräte** und wähle den Ort,
   dessen Ausstattung du ändern möchtest.
2. Tippe auf **Life Fitness**. Suche nach Nummer, Name oder Modellcode.
   Ein Tipp auf die Karte setzt den Haken. Die Lupe zeigt das Foto groß
   und öffnet auf Wunsch die Herstellerseite.
3. **Nummern einfügen** liest eine Liste wie `LF1: 001, 011, 039`. Dort
   kannst du auch **Studiovorlage laden (38)** wählen. Die Liste ersetzt
   die aktuelle Modellauswahl im Entwurf. Prüfe vor dem Speichern, ob
   pauschal aktivierte Maschinen, Bank, Kabelzug und Bike bleiben sollen.
4. **Speichern** übernimmt die Ausstattung für diesen Ort. Andere Orte und
   der Trainingsverlauf bleiben erhalten. Eine bereits bearbeitete Einheit
   kannst du auf der Heute-Seite ausdrücklich neu zusammenstellen lassen.

Neue und bisher unveränderte Standardstudios erhalten die Vorlage einmalig.
Sie enthält 20 Insignia-Geräte, eine Plate-Loaded-Beinpresse, sechs PWR-Play-
Stationen, sieben Bänke und Stationen sowie vier Ausdauergeräte. Die sechs
bisherigen Angaben zu freien Gewichten, Klimmzugstange, Bändern und Box
bleiben unter „Weitere Ausstattung“ separat einstellbar. Individuell
konfigurierte Studios behalten ihre bisherige Auswahl.

Mit **Nur an Geräten trainieren** ergeben sich für diese Vorlage 36
Kraftübungen, solange keine ausgeblendet sind. Für das Bankdrücken mit
Langhantel und andere freie Übungen muss der Schalter aus und die passende
Hantel vorhanden sein. **Heute → Bearbeiten → Übung hinzufügen** bietet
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
