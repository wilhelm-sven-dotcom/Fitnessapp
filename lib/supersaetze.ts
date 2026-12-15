import type { DailySession, PlannedExercise } from "@/lib/session-model";
import { restSecFor } from "@/lib/session-time";
import type { Exercise, Muscle } from "@/lib/types";
import { schontMuskeln } from "@/lib/erholung";

/** Das Paar verknüpft zwei Plätze im Plan. Ihre Sätze, Gewichte und
 *  Wiederholungen bleiben strikt getrennt, auch nach einem Wechsel. */
export type Supersatz = [string, string];

export const SUPERSATZ_BUDGET_MIN = 30;
export const WECHSEL_SEK = 30;

// Bewusst eng: keine schweren Kniebeugen, Hüftbeugen, ballistischen
// Bewegungen oder unbekannten Eigenübungen in einem schnellen Wechsel.
const PAARE = [
  [
    [
      "chest_press_machine",
      "dual_axis_press",
      "incline_press_machine",
      "decline_press_machine",
      "bench_db",
      "incline_db",
      "floorpress",
    ],
    ["cable_row", "row_machine", "high_row", "chest_row_db", "row1"],
  ],
  [["leg_extension"], ["leg_curl", "seated_leg_curl", "kneeling_curl"]],
  [
    ["shoulder_press_machine", "ohp_seat", "utility_press"],
    ["pulldown_machine", "lat_pulldown"],
  ],
  [
    ["pec_deck", "cable_fly", "db_fly"],
    ["reverse_fly_machine", "reverse_fly_db"],
  ],
  [
    [
      "curl_machine",
      "preacher_curl",
      "curl",
      "incline_curl",
      "hammer_curl",
      "cable_curl",
      "curl_bar",
    ],
    ["extension_machine", "pushdown", "tri_cable_oh", "tri_oh"],
  ],
];

function rang(a: Exercise, b: Exercise): number {
  if ([a, b].some((e) => e.custom || e.backCaution || !e.weighted || e.unit !== "Wdh")) return -1;
  return PAARE.findIndex(
    ([links, rechts]) =>
      (links.includes(a.id) && rechts.includes(b.id)) ||
      (links.includes(b.id) && rechts.includes(a.id)),
  );
}

export function istGegenspieler(a: Exercise, b: Exercise): boolean {
  return rang(a, b) >= 0;
}

type Katalog = readonly Exercise[] | Map<string, Exercise>;

function passend(
  it: PlannedExercise,
  katalog: Katalog,
  geschont: readonly Muscle[],
): Exercise | undefined {
  if (!(it.sets >= 2 && it.repLow >= 8)) return;
  const ex =
    katalog instanceof Map
      ? katalog.get(it.exerciseId)
      : katalog.find((e) => e.id === it.exerciseId);
  if (!ex) return;
  if (!schontMuskeln(ex, geschont)) return;
  return ex;
}

function normal(s: DailySession): boolean {
  return !s.completedAt && (!s.variant || s.variant === "normal");
}

/** Im Kurzplan ein optionales Paar wählen. Brust + Rudern hat Vorrang,
 *  innerhalb einer Kategorie gilt die Reihenfolge im Plan. */
export function supersatzVorschlag(
  session: DailySession,
  allLib: Katalog,
  budgetMin: number,
  geschont: readonly Muscle[] = [],
): Supersatz | undefined {
  if (!normal(session) || !(budgetMin > 0 && budgetMin <= SUPERSATZ_BUDGET_MIN)) return;
  const kandidaten = session.items.map((it) => passend(it, allLib, geschont));
  let best: Supersatz | undefined;
  let prioritaet = Infinity;
  for (const [i, a] of kandidaten.entries()) {
    if (!a) continue;
    for (let j = i + 1; j < kandidaten.length; j++) {
      const b = kandidaten[j];
      if (!b || session.items[i].id === session.items[j].id) continue;
      const r = rang(a, b);
      if (r >= 0 && r < prioritaet) {
        best = [session.items[i].id, session.items[j].id];
        prioritaet = r;
      }
    }
  }
  return best;
}

/** Nach Bearbeiten, Import oder Ortswechsel die Auswahl erneut prüfen.
 *  Kein stiller Austausch gegen ein anderes, nie bestätigtes Paar. */
export function aktiverSupersatz(
  session: DailySession,
  allLib: Katalog,
  geschont: readonly Muscle[] = [],
): Supersatz | undefined {
  const pair = session.supersatz;
  if (!normal(session) || !Array.isArray(pair) || pair.length !== 2 || pair[0] === pair[1]) return;
  const items = session.items.filter((it) => pair.includes(it.id));
  if (items.length !== 2 || items[0].id === items[1].id) return;
  const [a, b] = items.map((it) => passend(it, allLib, geschont));
  if (a && b && istGegenspieler(a, b)) return [items[0].id, items[1].id];
  return;
}

/** B direkt nach A einreihen, damit aufgewärmt wird, bevor B drankommt.
 *  Eine unpassende Auswahl fliegt raus, ohne Übungen zu löschen. */
export function ordneSupersatz(
  session: DailySession,
  allLib: Katalog,
  erlaubt: boolean,
): DailySession {
  if (!session.supersatz) return session;
  const paar = erlaubt ? aktiverSupersatz(session, allLib) : undefined;
  if (!paar) return { ...session, supersatz: undefined };
  const items = [...session.items];
  const a = items.findIndex((it) => it.id === paar[0]);
  const b = items.findIndex((it) => it.id === paar[1]);
  if (b !== a + 1) items.splice(a + 1, 0, ...items.splice(b, 1));
  return { ...session, items, supersatz: paar };
}

/** Nur die Pause von A wird zur Wechselzeit. Die Pause nach B und alle
 *  restlichen Einzelsätze behalten ihre normale Länge. */
export function supersatzErsparnisSek(
  session: DailySession,
  allLib: Katalog,
  offeneSaetze?: (itemId: string) => number,
): number {
  const paar = aktiverSupersatz(session, allLib);
  if (!paar) return 0;
  const [a, b] = session.items.filter((it) => paar.includes(it.id));
  const ex = passend(a, allLib, []);
  const runden = Math.min(offeneSaetze?.(a.id) ?? a.sets, offeneSaetze?.(b.id) ?? b.sets);
  return ex ? Math.max(0, runden) * (restSecFor(ex) - WECHSEL_SEK) : 0;
}
