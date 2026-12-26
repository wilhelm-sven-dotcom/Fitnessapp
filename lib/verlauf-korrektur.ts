import { ausgefuehrteTipps } from "@/lib/atlas/gewichtstipps";
import { hatArbeitssatz } from "@/lib/last-perf";
import { prTimeline } from "@/lib/records";
import { weeklySetStats } from "@/lib/set-plan";
import { isFilled, sessionVolume, workSets } from "@/lib/stats";
import { sessionDebrief, weekKeyOf } from "@/lib/trainer";
import type { Exercise, LoggedSession, SetEntry } from "@/lib/types";

/** Die geöffnete Fassung mitführen. Ein Index allein könnte nach einem
 * Abgleich auf einen anderen Satz zeigen, selbst bei gleichem Datum. */
export interface VerlaufStelle {
  einheit: LoggedSession;
  uebungIndex: number;
  satzIndex: number;
}

export function letzterEintrag({ einheit, uebungIndex, satzIndex }: VerlaufStelle): boolean {
  return !einheit.exercises.some((ex, i) =>
    hatArbeitssatz(i === uebungIndex ? ex.sets.filter((_, j) => j !== satzIndex) : ex.sets),
  );
}

/** Die Messung vor dem Folgesatz bezieht sich auf den entfernten Satz.
 * Nach einer reinen Eingabekorrektur bleiben dagegen beide Pausen gültig. */
function ohneSatz(sets: SetEntry[], index: number): SetEntry[] {
  const neu = sets.slice();
  neu.splice(index, 1);
  if (!sets[index].warmup && neu[index]?.pauseDavorSek != null) {
    neu[index] = { ...neu[index] };
    delete neu[index].pauseDavorSek;
    delete neu[index].pauseAtlas;
  }
  return neu;
}

function rekorde(log: LoggedSession[]): Map<string, number> {
  const anzahl = new Map<string, number>();
  for (const { date } of prTimeline(log)) anzahl.set(date, (anzahl.get(date) ?? 0) + 1);
  return anzahl;
}

/** Alte Texte können den falschen Rekord oder Wochenstand enthalten. Nur
 * tatsächlich betroffene Berichte neu berechnen. Für vergangene Einheiten
 * keine Empfehlung aus der Muskelbelastung der heutigen Woche ergänzen. */
export function aktualisiereAuswertungen(
  vorher: LoggedSession[], nachher: LoggedSession[], index: number,
  allLib: Exercise[], satzEntfernt: boolean,
): LoggedSession[] {
  const altePrs = rekorde(vorher);
  const neuePrs = rekorde(nachher);
  const woche = weekKeyOf(new Date(vorher[index].date));
  const einheitEntfernt = vorher.length !== nachher.length;
  return nachher.map((session, i) => {
    const ref = new Date(session.date);
    const prs = neuePrs.get(session.date) ?? 0;
    const bearbeitet = !einheitEntfernt && i === index;
    const rekordGeaendert = prs !== (altePrs.get(session.date) ?? 0);
    const wochenstandGeaendert = satzEntfernt && i >= index && weekKeyOf(ref) === woche;
    if (!bearbeitet && (!session.debrief?.length || !(rekordGeaendert || wochenstandGeaendert))) return session;

    const log = nachher.slice(0, i + 1);
    const week = weeklySetStats(log, ref);
    const debrief = sessionDebrief({
      session, log, allLib, readiness: session.readiness,
      summary: {
        sets: session.exercises.reduce((n, ex) => ex.unit === "Min" ? n : n + workSets(ex.sets).filter(isFilled).length, 0),
        tonnage: sessionVolume(session), prs,
        weekSets: week.collected, weekTarget: week.target,
      },
    }).slice(0, 2);
    return { ...session, debrief };
  });
}

/** Orts-Aliasse werden nur für die Anzeige aufgelöst. Die Übungsliste
 * bleibt dabei identisch, sodass wir das Originalprotokoll ändern können. */
export function korrigiereVerlauf(
  log: LoggedSession[], stelle: VerlaufStelle, neu: SetEntry | null, allLib: Exercise[],
): LoggedSession[] | null {
  const { einheit, uebungIndex, satzIndex } = stelle;
  const index = log.findIndex(s => s.date === einheit.date && s.exercises === einheit.exercises);
  const session = log[index];
  const ex = session?.exercises[uebungIndex];
  const vorher = ex?.sets[satzIndex];
  const uebung = ex && allLib.find(e => e.id === ex.id);
  if (!vorher || ex.unit === "Min" || uebung?.pattern === "cardio") return null;

  let sets: SetEntry[];
  if (neu) {
    const wert = ex.unit === "Sek" ? "intensity" : "rir";
    const note = neu[wert];
    const min = wert === "intensity" ? 1 : 0;
    const mitGewicht = ex.unit !== "Sek" && uebung?.weighted !== false;
    if (!Number.isSafeInteger(Number(neu.reps)) || !(Number(neu.reps) > 0) ||
        (mitGewicht && neu.weight && (!Number.isFinite(Number(neu.weight)) || Number(neu.weight) <= 0)) ||
        (note != null && (!Number.isInteger(note) || note < min || note > min + 4))) return null;
    const satz = { ...vorher, reps: neu.reps };
    if (mitGewicht) satz.weight = neu.weight;
    if (!vorher.warmup) {
      if (note == null) delete satz[wert];
      else satz[wert] = note;
    }
    if (satz.reps === vorher.reps && satz.weight === vorher.weight && satz[wert] === vorher[wert]) return log;
    sets = ex.sets.slice();
    sets[satzIndex] = satz;
  } else sets = ohneSatz(ex.sets, satzIndex);

  // Wie beim Abschluss keine Übungen aus bloß vorbefüllten Aufwärmsätzen.
  const exercises = session.exercises.slice();
  if (neu || hatArbeitssatz(sets)) {
    const korrigiert = { ...ex, sets };
    if (korrigiert.gewichtTipps) {
      // Nach Entfernen eines Arbeitssatzes ist auch die Position aller
      // folgenden Sätze verschoben. Keine fremden Folgewerte zuordnen.
      const bis = neu || vorher.warmup ? Infinity : workSets(ex.sets.slice(0, satzIndex)).length;
      const tipps = ausgefuehrteTipps(ex.gewichtTipps, sets).filter(t => t.satz <= bis);
      if (tipps.length) korrigiert.gewichtTipps = tipps;
      else delete korrigiert.gewichtTipps;
    }
    exercises[uebungIndex] = korrigiert;
  }
  else exercises.splice(uebungIndex, 1);
  const next = log.slice();
  if (neu || exercises.some(e => hatArbeitssatz(e.sets))) next[index] = { ...session, exercises };
  else next.splice(index, 1);
  return aktualisiereAuswertungen(log, next, index, allLib, !neu && !vorher.warmup);
}
