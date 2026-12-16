import type { LoggedSession } from "./types";

/** Keine Trainingsdetails, Namen, Gesundheitsdaten aus dem Check-in oder Ortsangaben. */
export interface FitnessZeit {
  start: string;
  ende: string;
  dauerSek: number;
  gerundet: boolean;
}

export const KURZBEFEHL = "Spotter Training";

function isoZeit(zeit: string) {
  // Historische Einträge ohne Uhrzeit oder Zeitzone erlauben keinen eindeutigen Start.
  if (typeof zeit !== "string" ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(zeit))
    return NaN;
  const tag = zeit.slice(0, 10);
  const datum = new Date(tag);
  if (!Number.isFinite(datum.valueOf()) || datum.toISOString().slice(0, 10) !== tag) return NaN;
  return Date.parse(zeit);
}

/** Nur gespeichertes Krafttraining mit tatsächlichem Beginn und gemessener Dauer.
 *  Ältere Einträge speichern die Dauer in ganzen Minuten. Keine Planzeiten übernehmen. */
export function fitnessZeit(s?: LoggedSession, jetzt = Date.now()): FitnessZeit | null {
  if (!s || !s.exercises.some(ex => (ex.unit === "Wdh" || ex.unit === "Sek") &&
      ex.sets.some(satz => !satz.warmup && Number(satz.reps) > 0))) return null;
  const start = isoZeit(s.date);
  const min = s.durationMin;
  if (!Number.isFinite(start) || min == null || !Number.isInteger(min) || min < 1 || min > 360)
    return null;
  const gerundet = s.endedAt == null;
  const ende = s.endedAt == null ? start + min * 60_000 : isoZeit(s.endedAt);
  const dauer = ende - start;
  if (!Number.isFinite(ende) || ende > jetzt || dauer < 1000 || dauer > 360 * 60_000 ||
      Math.max(1, Math.round(dauer / 60_000)) !== min) return null;
  return {
    start: new Date(start).toISOString(),
    ende: new Date(ende).toISOString(),
    dauerSek: Math.round(dauer / 1000),
    gerundet,
  };
}

/** Explizite Feldliste auch für die Datei. Ein erweitertes Objekt darf keine
 *  zusätzlichen Angaben in die URL oder den Export übernehmen. */
export function fitnessJson({ start, ende, dauerSek, gerundet }: FitnessZeit) {
  return JSON.stringify({ start, ende, dauerSek, gerundet });
}

// https://support.apple.com/de-de/guide/shortcuts/apd624386f42/ios
export function fitnessKurzbefehl(zeit: FitnessZeit) {
  return `shortcuts://run-shortcut?name=${encodeURIComponent(KURZBEFEHL)}&input=text&text=${encodeURIComponent(fitnessJson(zeit))}`;
}
