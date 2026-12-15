/**
 * Small equipment helpers for the gym. The weight logged for a dumbbell
 * exercise is per dumbbell — `dumbbellHint` spells that out and adds the
 * total across both hands, so there's no mental math mid-set.
 */

import { STATIONEN, ZEITGERAETE } from "@/lib/studio";
import { MASCHINEN } from "@/lib/exercises";
import { fmtGewicht } from "@/lib/format";
import type { Exercise } from "@/lib/types";

const EINE_KURZHANTEL = new Set([
  "rdl_single", "row1", "pullover_db", "tri_oh", "concentration_curl", "calf_raise_db", "preacher_curl",
]);

/** Einarmige Sätze werden mit derselben Hantel auf beiden Seiten ausgeführt. */
export function kurzhantelAnzahl(ex: Pick<Exercise, "id" | "req">): 1 | 2 | undefined {
  if (!ex.req.some((k) => k === "db" || k === "dumbbell")) return undefined;
  return EINE_KURZHANTEL.has(ex.id) ? 1 : 2;
}

/**
 * Hint shown under the weight input of a dumbbell set, e.g.
 * `dumbbellHint(17.5)` → „2 × 17,5 kg · 35 kg gesamt". Null for empty/zero.
 */
export function dumbbellHint(weightKg: number, anzahl: 1 | 2 = 2): string | null {
  if (!weightKg || weightKg <= 0) return null;
  if (anzahl === 1) return `Eine Kurzhantel mit ${fmtGewicht(weightKg)} kg`;
  return `2 × ${fmtGewicht(weightKg)} kg · ${fmtGewicht(weightKg * 2)} kg gesamt`;
}

const GERAET: Record<string, string> = {
  db: "Kurzhanteln",
  dumbbell: "Kurzhanteln",
  kb: "Kettlebell",
  kettlebell: "Kettlebell",
  bar: "Langhantel",
  pullup: "Klimmzugstange",
  rings: "Turnringe",
  bands: "Bänder",
  box: "Erhöhung",
  bench: "Hantelbank",
  cable: "Kabelzug",
  machine: "Maschine",
  ...STATIONEN,
  ...ZEITGERAETE,
  weight: "Freies Gewicht",
  ...Object.fromEntries(MASCHINEN.map((m) => [m.key, m.label])),
};

/** Gerät einer Übung als Text für Listen: „Langhantel + Hantelbank“,
 *  ohne Anforderung „Körpergewicht“. */
export function geraetText(req: readonly string[] | undefined): string {
  const teile = (req ?? []).filter((t) => t !== "none").map((t) => GERAET[t] ?? t);
  return teile.length ? [...new Set(teile)].join(" + ") : "Körpergewicht";
}
