import { band } from "@/lib/readiness";
import { workSets } from "@/lib/stats";
import type { AppSettings, LoggedSession } from "@/lib/types";
import { TAG_MS } from "@/lib/zeit";

export type Phase = "aufbau" | "intensiv" | "entlastung";

export interface PhaseState {
  phase: Phase;
  /** Verschiedene Krafttage in drei Siebentagesfenstern, jüngstes zuerst. */
  strengthDays: number[];
  due: boolean;
  reason: string;
  title: string;
  focus: string;
  returning: boolean;
}

/** So viele Tage gilt eine bestätigte Entlastungswoche. */
export const ENTLASTUNG_TAGE = 7;
/** Anteil der Last in der Entlastungswoche (dazu ein Satz weniger). Derselbe
 *  Faktor gewichtet eine Entlastungs-Einheit in der Belastungskurve. */
export const ENTLASTUNG_LAST = 0.6;
export const ENTLASTUNG_PROZENT = Math.round(ENTLASTUNG_LAST * 100);

type Settings = Pick<AppSettings, "lastDeloadDate">;

export function deloadAktiv(settings: Settings, ref: Date = new Date()): boolean {
  if (!settings.lastDeloadDate) return false;
  const elapsed = ref.getTime() - Date.parse(settings.lastDeloadDate);
  return elapsed >= 0 && elapsed < ENTLASTUNG_TAGE * TAG_MS;
}

// Lokale Kalendertage bleiben auch bei 23 oder 25 Stunden genau einen Tag auseinander.
const tag = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / TAG_MS;

interface Krafttag {
  sets: number;
  hard: number;
  low: boolean;
}

/** Arbeitssätze je Tag bündeln. Mehrere Einträge zählen für die Frequenz
 *  und die Tagesform nur einmal. Zeitblöcke (Min) sind Ausdauer/Mobilität. */
function krafttage(log: readonly LoggedSession[], ref: Date) {
  const tage = new Map<number, Krafttag>();
  const heute = tag(ref);
  for (const s of log) {
    if (s.isBackReset || s.isDeload) continue;
    const date = new Date(s.date);
    const age = heute - tag(date);
    if (!Number.isFinite(age) || date > ref || age >= 21) continue;
    const day = tage.get(age) ?? { sets: 0, hard: 0, low: false };
    const vor = day.sets;
    for (const ex of s.exercises ?? []) {
      if (ex.unit === "Min") continue;
      for (const st of workSets(ex.sets)) {
        const reps = Number(st.reps);
        if (!Number.isFinite(reps) || reps <= 0) continue;
        day.sets++;
        if (st.rir === 0 || st.rir === 1) day.hard++;
      }
    }
    if (day.sets === vor) continue;
    if (s.readiness && band(s.readiness.score) === "low") day.low = true;
    tage.set(age, day);
  }
  return tage;
}

/**
 * Persönliche Vorschlagsregel, kein fester Trainingszyklus. Nur regelmäßiges
 * Krafttraining UND wiederholte Hinweise auf hohe Beanspruchung zählen.
 * Der allgemeine Belastungsindex enthält auch Cardio und bleibt hier außen vor.
 */
export function phaseState(
  settings: Settings,
  log: readonly LoggedSession[],
  ref: Date = new Date(),
): PhaseState {
  const days = krafttage(log, ref);
  const strengthDays = [0, 0, 0];
  const sets = [0, 0, 0];
  let low = 0;
  let hard = 0;
  for (const [age, day] of days) {
    const week = Math.floor(age / 7);
    strengthDays[week]++;
    sets[week] += day.sets;
    if (week === 0) {
      if (day.low) low++;
      if (day.hard >= 2) hard++;
    }
  }

  const ages = [...days.keys()].sort((a, b) => a - b);
  const gap = ages.some((age, i) => i > 0 && age - ages[i - 1] > 7);
  const returning =
    log.length > 0 && (strengthDays[0] === 0 || days.size < 2 || ages[1] - ages[0] > 7);
  const since = ref.getTime() - Date.parse(settings.lastDeloadDate ?? "");
  const active = deloadAktiv(settings, ref);
  const recent = since >= 0 && since < (ENTLASTUNG_TAGE + 21) * TAG_MS;
  const regular = !gap && !recent && strengthDays.every((n) => n >= 3);
  const moreSets = sets[0] >= 1.3 * ((sets[1] + sets[2]) / 2);
  const due = regular && (low >= 2 || (hard >= 2 && moreSets));

  const base = { strengthDays, returning, due };
  if (active)
    return {
      ...base,
      phase: "entlastung",
      title: "Entlastungswoche",
      reason: "Du hast die Entlastung für sieben Tage gestartet.",
      focus: `Trainiere mit etwa ${ENTLASTUNG_PROZENT} % der üblichen Last und möglichst einem Satz weniger pro Übung.`,
    };
  if (regular) {
    const schnitt = String((sets[1] + sets[2]) / 2).replace(".", ",");
    const zeichen =
      low >= 2
        ? `An ${low} der letzten ${strengthDays[0]} Krafttage war deine Tagesform niedrig.`
        : `In den letzten sieben Tagen hast du ${sets[0]} Sätze gemacht, zuvor im Schnitt ${schnitt}. An ${hard} Tagen hast du nahe am Limit trainiert.`;
    return {
      ...base,
      phase: "intensiv",
      title: "Kraft-Phase",
      reason: due
        ? `Du hast drei Wochen lang mindestens dreimal pro Woche trainiert. ${zeichen}`
        : "Du trainierst regelmäßig. Deine Einträge zeigen aktuell keinen Grund für eine leichtere Woche.",
      focus: due
        ? "Eine leichtere Woche ist eine Option. Du entscheidest, ob du sie startest."
        : "Steigere dich nur bei sauberer Technik und lass ein bis zwei Wiederholungen in Reserve.",
    };
  }
  return {
    ...base,
    phase: "aufbau",
    title: "Aufbau-Phase",
    reason: recent
      ? "Die letzte Entlastung liegt erst kurz zurück."
      : !log.length
        ? "Deine Krafttage und deine Tagesform bestimmen, wann eine leichtere Woche sinnvoll sein kann."
        : gap || strengthDays[0] === 0
          ? "Eine Trainingspause gibt dir bereits Zeit zur Erholung."
          : "Unter drei Krafttagen pro Woche reicht es meist, die einzelne Einheit an deine Tagesform anzupassen.",
    focus: returning
      ? "Steig kontrolliert ein und lass ein paar Wiederholungen in Reserve."
      : "Trainiere nach Tagesform und steigere die Wiederholungen bei sauberer Technik.",
  };
}
