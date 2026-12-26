import { istGeraeteUebung, LIB } from "@/lib/exercises";
import type { Exercise, LastPerf, LoggedSession, ModellKey, RelatedPerf, SetEntry } from "@/lib/types";
import { muscleOf } from "@/lib/volume";

import { gleicherOrt } from "@/lib/varianten";

/** Nur ein gefüllter ARBEITSSATZ zählt als Leistung — ein Eintrag nur aus
 *  Aufwärmsätzen (vorbelegte Wiederholungen) würde den nächsten Vorschlag auf
 *  „3 × 1“ zusammenfallen lassen. */
export const hatArbeitssatz = (sets?: SetEntry[]): boolean =>
  !!sets && sets.some((s) => !s.warmup && Number.isFinite(Number(s.reps)) && Number(s.reps) > 0);

/**
 * Letzte Leistung einer Übung — der AUSGANGSWERT für den nächsten Vorschlag.
 *
 * Entlastungs- und Test-Einheiten zählen dafür nicht: In der Entlastungswoche
 * stehen bewusst 60 % auf der Stange, am Testtag ein schwerer Dreier. Vorher
 * rechnete die App nach einer Entlastung von den 60 % weiter (und in der
 * Entlastungswoche selbst ab der zweiten Einheit 60 % von 60 %), nach einem
 * Testtag vom Testgewicht. Gibt es NUR solche Einheiten, gilt die jüngste
 * davon — besser ein schiefer Anker als gar keiner.
 *
 * Maschinen und Kabelzüge haben je nach Studio andere Hebel und Übersetzungen.
 * Alte Einträge ohne Ort gelten nur, solange die Übung noch keine Leistung
 * mit bekanntem Ort hat. Freie Gewichte bleiben ortsübergreifend vergleichbar.
 * Erwartet den Verlauf chronologisch (älteste zuerst), wie er gespeichert ist.
 */
export function lastPerfOf(
  log: readonly LoggedSession[],
  id: string,
  ort?: string,
  katalog: readonly Exercise[] = LIB,
  ortId?: string,
  modell?: ModellKey,
  nurModell = false,
): LastPerf | null {
  const ziel = ort && katalog.find((e) => e.id === id);
  const hier = ziel && istGeraeteUebung(ziel) && ort;
  let ortBekannt = false;
  let alt: LastPerf | null = null;
  let altErsatz: LastPerf | null = null;
  let ersatz: LastPerf | null = null;
  for (let i = log.length - 1; i >= 0; i--) {
    const s = log[i];
    const ex = s.exercises?.find((e) => e.id === id);
    if (!ex || !hatArbeitssatz(ex.sets)) continue;
    // Verschiedene Übersetzungen. Für ein gastweise gewähltes Gerät zählt
    // ausschließlich ein am selben Modell protokollierter Satz.
    if (modell && (nurModell || ex.modell) && ex.modell !== modell) continue;
    const lp: LastPerf = { sets: ex.sets, date: s.date, note: ex.note };
    const normal = !s.isDeload && !s.isExam;
    if (hier) {
      if (!s.ort && !s.ortId) {
        if (normal) alt ??= lp;
        else altErsatz ??= lp;
        continue;
      }
      ortBekannt = true;
      if (!gleicherOrt(s, hier, ortId)) continue;
    }
    if (normal) return lp;
    ersatz ??= lp;
  }
  return hier && !ortBekannt ? alt ?? altErsatz : ersatz;
}

/** Reine Anzeige, nie für die Gewichtsempfehlung. Ist ein Gerät im Spiel,
 *  zeigen wir nur Vergleichssätze vom selben Ort. */
export function lastPerfRelatedOf(
  log: readonly LoggedSession[],
  id: string,
  ort?: string,
  katalog: readonly Exercise[] = LIB,
  ortId?: string,
): RelatedPerf | null {
  const ziel = katalog.find((e) => e.id === id);
  if (!ziel) return null;
  const zielAmGeraet = istGeraeteUebung(ziel);
  const zielMuskel = muscleOf(ziel).primary;
  for (let i = log.length - 1; i >= 0; i--) {
    const andererOrt = ort && !gleicherOrt(log[i], ort, ortId);
    if (andererOrt && zielAmGeraet) continue;
    for (const se of log[i].exercises ?? []) {
      if (se.id === id || !hatArbeitssatz(se.sets)) continue;
      const kand = katalog.find((e) => e.id === se.id);
      if (!kand || kand.pattern !== ziel.pattern) continue;
      if (andererOrt && istGeraeteUebung(kand)) continue;
      if (muscleOf(kand).primary !== zielMuskel) continue;
      return { sets: se.sets, date: log[i].date, exName: kand.name };
    }
  }
  return null;
}
