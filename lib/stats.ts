import type { LoggedSession, SetEntry } from "@/lib/types";
import { wochenverlauf } from "@/lib/wochenziel";

/** A set counts as "done" once reps are entered. */
export const isFilled = (s: SetEntry) => s.reps !== "" && s.reps != null;

/** Working sets only — warm-ups never count toward volume, PRs or progression.
 *  Tolerates a missing `sets` array (legacy/partial sessions) so callers that
 *  walk the whole history never throw. */
export const workSets = (sets: SetEntry[]) => (sets ?? []).filter((s) => !s.warmup);

/** Total weight × reps across all working sets of a session. */
export function sessionVolume(s: LoggedSession): number {
  return (s.exercises ?? []).reduce(
    (sum, ex) =>
      sum +
      workSets(ex.sets).reduce(
        (a, st) => a + (Number(st.weight) || 0) * (Number(st.reps) || 0),
        0,
      ),
    0,
  );
}

/** Epley estimated 1RM. */
export const oneRm = (w: number, r: number) => w * (1 + r / 30);

/** Jede Woche hat ihr damaliges Ziel. Die laufende Woche kann die Serie
 * bereits verlängern, aber erst nach ihrem Ende unterbrechen. */
export function weeklyStreak(log: LoggedSession[], ref: Date = new Date()): number {
  const wochen = wochenverlauf(log, ref, Math.min(261, log.length + 1));
  let streak = 0;
  for (const [i, woche] of wochen.entries()) {
    if (woche.anzahl >= woche.ziel) streak++;
    else if (i > 0) break;
  }
  return streak;
}
