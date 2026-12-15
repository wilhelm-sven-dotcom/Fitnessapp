import type { LoggedSession, Readiness } from "@/lib/types";
import { TAG_MS } from "@/lib/zeit";

export type ReadinessBand = "low" | "mid" | "high";

const norm = (v: number) => (v - 1) / 2; // 1→0, 2→0.5, 3→1

/** Ein guter Schlaf gleicht starke Erschöpfung oder Rückenbeschwerden
 * nicht aus. Leichter Muskelkater schließt zunächst nur Extrasätze aus.
 * Die Einordnung ist eine Trainingsregel, kein medizinischer Messwert. */
export function readinessScore(r: { sleep: number; energy: number; back: number; soreness?: number }): number {
  const wert = 0.3 * norm(r.sleep) + 0.3 * norm(r.energy) + 0.4 * norm(r.back);
  if (r.energy === 1 || r.back === 1 || r.soreness === 2) return Math.min(wert, 0.35);
  return r.soreness === 1 ? Math.min(wert, 0.7) : wert;
}

export function tagesformText(r: Readiness | null): string {
  if (!r) return "Tagesform noch offen.";
  if (band(r.score) === "low") return "Heute leichter trainieren.";
  return band(r.score) === "high" ? "Gute Tagesform." : "Normale Tagesform.";
}

export function band(score: number): ReadinessBand {
  return score < 0.4 ? "low" : score <= 0.75 ? "mid" : "high";
}

export interface ReadinessScale {
  setDelta: number;
  loadMult: number;
  cap: boolean;
}

export function scaleFor(b: ReadinessBand): ReadinessScale {
  if (b === "low") return { setDelta: -1, loadMult: 0.95, cap: true };
  if (b === "high") return { setDelta: 1, loadMult: 1, cap: false };
  return { setDelta: 0, loadMult: 1, cap: false };
}

export const NEUTRAL_SCALE: ReadinessScale = { setDelta: 0, loadMult: 1, cap: false };

/** Nur bei mindestens drei Sätzen kürzen. Eine Entlastung darf einen
 *  manuell gewählten Einzelsatz nie auf zwei Sätze anheben. */
export function saetzeNachTagesform(sets: number, scale: ReadinessScale): number {
  return Math.max(Math.min(2, sets), sets + Math.min(1, scale.setDelta));
}

const STUFE = (v: unknown): v is 1 | 2 | 3 => v === 1 || v === 2 || v === 3;

/**
 * Tagesform der jüngsten Einheit mit Check-in aus den letzten `tage` Tagen —
 * Vorschlag „wie zuletzt“ auf Wunsch. Ohne Auswahl startet der Check-in neutral.
 */
export function lastReadiness(
  log: LoggedSession[],
  tage = 7,
  now = Date.now(),
): Readiness | null {
  let best: { t: number; r: Readiness } | null = null;
  for (const s of log) {
    const r = s.readiness;
    if (!r || !STUFE(r.sleep) || !STUFE(r.energy) || !STUFE(r.back)) continue;
    const t = new Date(s.date).getTime();
    if (!Number.isFinite(t) || now - t > tage * TAG_MS || t > now) continue;
    if (!best || t > best.t) best = { t, r };
  }
  return best ? best.r : null;
}
