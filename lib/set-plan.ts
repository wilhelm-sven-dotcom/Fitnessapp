import type { LoggedSession } from "@/lib/types";
import { ganzeWoche, wochenziel } from "@/lib/wochenziel";

/** Abgeschlossene Kraftsätze in der Kalenderwoche um `ref`. */
export function weeklySetCount(log: LoggedSession[], ref: Date): number {
  return ganzeWoche(log, ref).saetze;
}

export interface WeeklySetStats {
  collected: number;
  target: number;
  pct: number; // 0..1 toward the weekly goal
}

/** Dasselbe Wochenziel wie im Kalender, skaliert auf den üblichen Umfang
 * pro Krafttag. Ohne verlässlichen Verlauf zunächst sechs Sätze pro Tag. */
export function weeklySetStats(log: LoggedSession[], ref: Date = new Date()): WeeklySetStats {
  const { saetze: collected, ziel, saetzeProTag } = wochenziel(log, ref);
  const target = Math.min(80, Math.round(ziel * (saetzeProTag ?? 6)));
  return { collected, target, pct: Math.min(1, collected / target) };
}
