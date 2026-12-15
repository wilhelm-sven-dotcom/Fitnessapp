import { passtZurSchonung, poolFor } from "@/lib/progression";
import { technikTipp } from "@/lib/technik";
import { fitToBudget } from "@/lib/session-time";
import { muscleOf, MUSCLE_LABEL, volumeTargetFor } from "@/lib/volume";
import { TAG_MS, weekStartMon } from "@/lib/zeit";
import { workSets } from "@/lib/stats";
import {
  todayKey,
  type DailySession,
  type PlannedExercise,
  type SessionVariant,
} from "@/lib/session-model";
import type {
  Exercise,
  InjuryArea,
  LoggedSession,
  Muscle,
  Pattern,
  ResolvedSlot,
} from "@/lib/types";

/**
 * Deterministischer Einheiten-Generator — das Sicherheitsnetz, wenn ATLAS
 * (KI) offline ist oder kein Server-Key existiert. Baut aus dem GESAMTEN
 * Katalog eine bedarfsgerechte Einheit: Muskeln mit Wochen-Defizit und
 * langer Pause zuerst, innerhalb eines Musters die am längsten nicht
 * verwendete Übung (Abwechslungs-Druck), Rücken-/Verletzungsschonung wie im
 * bisherigen Regelwerk, danach `fitToBudget` für die Zeit.
 */

export interface FallbackOpts {
  allLib: Exercise[];
  has: (k: string) => boolean;
  log: LoggedSession[];
  budgetMin: number;
  backSafe?: boolean;
  injuries?: InjuryArea[];
  variant?: SessionVariant;
  /** Vom Nutzer deaktivierte Übungs-Ids — fliegen aus allen Auswahl-Pools.
   *  (Die Reset-Variante behält ihre festen Reha-Ids — Sicherheitsprogramm.) */
  disabled?: string[];
}

/** Deaktivierte Ids als Set fürs Pool-Filtern (Aufrufe sind selten). */
function blockedOf(opts: FallbackOpts): ReadonlySet<string> | undefined {
  return opts.disabled?.length ? new Set(opts.disabled) : undefined;
}

/** Muskel → Muster, die ihn primär treffen (für die Bedarfs-Füllung). */
const MUSCLE_PATTERNS: Record<Muscle, Pattern[]> = {
  chest: ["hpush"],
  back: ["hpull", "vpull"],
  shoulders: ["vpush", "lateral"],
  biceps: ["arm", "vpull"],
  triceps: ["arm", "hpush"],
  forearms: ["arm"],
  quads: ["squat", "lunge"],
  adductors: ["hinge"],
  hamstrings: ["hinge"],
  glutes: ["hinge", "lunge"],
  calves: ["calf"],
  core: ["core"],
};

/** Letzte Verwendung je Übungs-Id (ms-Timestamp; undefined = nie). */
function lastUsedMap(log: LoggedSession[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of log) {
    const t = new Date(s.date).getTime();
    for (const ex of s.exercises ?? []) {
      const prev = m.get(ex.id);
      if (prev == null || t > prev) m.set(ex.id, t);
    }
  }
  return m;
}

/** Arbeitssätze je Muskel in der laufenden Woche. */
function weekMuscleSets(
  log: LoggedSession[],
  allLib: Exercise[],
): Map<Muscle, number> {
  const byId = new Map(allLib.map((e) => [e.id, e]));
  const mon = weekStartMon();
  const m = new Map<Muscle, number>();
  for (const s of log) {
    if (new Date(s.date) < mon) continue;
    for (const se of s.exercises ?? []) {
      const ex = byId.get(se.id);
      if (!ex || ex.pattern === "cardio") continue;
      const sets = workSets(se.sets ?? []).filter((satz) => Number(satz.reps) > 0).length;
      if (!sets) continue;
      const { primary, secondary } = muscleOf(ex);
      m.set(primary, (m.get(primary) ?? 0) + sets);
      if (secondary) m.set(secondary, (m.get(secondary) ?? 0) + sets * 0.5);
    }
  }
  return m;
}

/** Tage seit ein Muskel zuletzt primär trainiert wurde (kein Eintrag = unbekannt). */
function daysSinceMuscle(
  log: LoggedSession[],
  allLib: Exercise[],
): Map<Muscle, number> {
  const byId = new Map(allLib.map((e) => [e.id, e]));
  const m = new Map<Muscle, number>();
  const now = Date.now();
  for (const s of log) {
    const days = Math.floor((now - new Date(s.date).getTime()) / TAG_MS);
    if (!Number.isFinite(days) || days < 0) continue;
    for (const se of s.exercises ?? []) {
      const ex = byId.get(se.id);
      if (!ex || ex.pattern === "cardio" || !workSets(se.sets ?? []).some((satz) => Number(satz.reps) > 0)) continue;
      const { primary } = muscleOf(ex);
      const prev = m.get(primary);
      if (prev == null || days < prev) m.set(primary, days);
    }
  }
  return m;
}

/** Übungen der letzten Einheit — werden gemieden, wenn der Pool es hergibt. */
function lastSessionIds(log: LoggedSession[]): Set<string> {
  const last = log[log.length - 1];
  return new Set((last?.exercises ?? []).map((e) => e.id));
}

function pickFromPool(
  pattern: Pattern,
  opts: FallbackOpts,
  used: Set<string>,
  lastUsed: Map<string, number>,
  avoid: Set<string>,
): Exercise | null {
  let pool = sichererPool(pattern, opts).filter((e) => !used.has(e.id));
  if (!pool.length) return null;
  // Abwechslung: nicht dieselbe Übung wie in der letzten Einheit, wenn möglich.
  const fresh = pool.filter((e) => !avoid.has(e.id));
  if (fresh.length) pool = fresh;

  // Am längsten nicht verwendet zuerst (nie verwendet = ganz vorn).
  pool.sort((a, b) => (lastUsed.get(a.id) ?? 0) - (lastUsed.get(b.id) ?? 0));
  return pool[0] ?? null;
}

/** Eine Schonung gilt auch bei kleiner Geräteauswahl, für die Hauptübung
 *  ebenso wie für die Zusatzsätze beim Auffüllen langer Einheiten. */
function sichererPool(pattern: Pattern, opts: FallbackOpts): Exercise[] {
  return poolFor(pattern, opts.has, opts.allLib, blockedOf(opts)).filter((e) => passtZurSchonung(e, opts));
}

function whyLine(
  ex: Exercise,
  need: { deficit: number; days: number | undefined } | undefined,
): string {
  const { primary } = muscleOf(ex);
  const label = MUSCLE_LABEL[primary];
  if (need?.days != null && need.days >= 5) return `${label} war ${Math.round(need.days)} Tage nicht dran — Zeit für einen Reiz.`;
  if (need && need.deficit > 2) return `Zum Wochenziel für ${label} fehlen dir noch ${Math.ceil(need.deficit)} Sätze.`;
  if (ex.pattern === "core") return "Stabile Mitte trägt alles andere.";
  return `Hält ${label} in der Rotation.`;
}

const RESET_IDS = ["birddog", "pushup", "deadbug", "squat_bw", "sideplank", "gb_march"];
const EXAM_PATTERNS: Pattern[] = ["squat", "hinge", "hpush", "vpull"];

/** Baut die heutige Einheit deterministisch. Wirft nie; im Extremfall (leerer
 *  Katalog) kommt eine leere Item-Liste zurück, die die UI abfängt. */
export function generateFallbackSession(opts: FallbackOpts): DailySession {
  const variant = opts.variant ?? "normal";
  const lastUsed = lastUsedMap(opts.log);
  const avoid = lastSessionIds(opts.log);
  const used = new Set<string>();
  const byId = new Map(opts.allLib.map((e) => [e.id, e]));

  let name = "Ganzkörper";
  let focus = "Ganzkörper";
  let briefing = "";
  const picked: Exercise[] = [];
  const whyById = new Map<string, string>();
  let reihenfolge: Muscle[] = [];

  if (variant === "reset") {
    name = "Rücken-Reset";
    focus = "Stabilität";
    briefing =
      "Heute keine Lasten: eine gewichtsfreie Stabi-Einheit, die deinen unteren Rücken beruhigt und die Mitte wieder aufbaut.";
    const pull = opts.has("bands") ? "band_row" : opts.has("rings") ? "ringrow" : opts.has("pullup") ? "pullup" : null;
    const ids = [...RESET_IDS.slice(0, 2), ...(pull ? [pull] : []), ...RESET_IDS.slice(2)];
    for (const id of ids) {
      const ex = byId.get(id);
      if (ex) picked.push(ex);
    }
  } else if (variant === "exam") {
    name = "Die Prüfung";
    focus = "Maximalkraft-Test";
    briefing =
      "Testtag: vier Grundmuster, jeweils sauber hochgerampt bis zum schweren Satz. Keine Rekordjagd um jeden Preis — Technik entscheidet.";
    for (const pat of EXAM_PATTERNS) {
      // Fürs Testen zählt Vertrautheit: die zuletzt trainierte Übung des Musters.
      const pool = sichererPool(pat, opts);
      if (!pool.length) continue;
      const sorted = [...pool].sort(
        (a, b) => (lastUsed.get(b.id) ?? 0) - (lastUsed.get(a.id) ?? 0),
      );
      const ex = sorted[0];
      if (ex && !used.has(ex.id)) {
        used.add(ex.id);
        picked.push(ex);
      }
    }
  } else {
    // ── Bedarfsanalyse: Wochen-Defizit + Tage seit letztem Reiz. ──
    const weekSets = weekMuscleSets(opts.log, opts.allLib);
    const since = daysSinceMuscle(opts.log, opts.allLib);
    const need = new Map<Muscle, { deficit: number; days: number | undefined; score: number }>();
    for (const m of Object.keys(MUSCLE_PATTERNS) as Muscle[]) {
      // Zielband je Muskel: kleine Muskeln (Bizeps, Trizeps, Waden,
      // Unterarme) brauchen weniger direkte Sätze. Mit EINEM Ziel für alle
      // standen sie dauerhaft ganz oben im Bedarf.
      const deficit = Math.max(0, volumeTargetFor(m).min - (weekSets.get(m) ?? 0));
      const days = since.get(m);
      // Die Sieben begrenzt nur die Priorität. Im Text zählen echte Trainingstage.
      need.set(m, { deficit, days, score: deficit * 2 + Math.min(7, days ?? 7) });
    }
    const ranked = [...need.entries()].sort((a, b) => b[1].score - a[1].score);

    // Skelett: 1 Unterkörper, 1 Druck, 1 Zug — jeweils das bedürftigste Muster.
    const patternNeed = (p: Pattern): number => {
      let s = 0;
      for (const [m, n] of need) if (MUSCLE_PATTERNS[m].includes(p)) s = Math.max(s, n.score);
      return s;
    };
    // Nur Muster, für die es am Ort überhaupt Übungen gibt. Im Studio „nur
    // an Geräten“ gibt es z. B. keinen Ausfallschritt — gewann er den
    // Vergleich, blieb der Platz der Unterkörper-Hauptübung leer.
    const hatUebungen = (p: Pattern): boolean =>
      sichererPool(p, opts).length > 0;
    const bestOf = (cands: Pattern[]): Pattern | null => {
      const da = cands.filter(hatUebungen);
      return da.length ? [...da].sort((a, b) => patternNeed(b) - patternNeed(a))[0] : null;
    };

    const patterns: Pattern[] = [
      bestOf(["squat", "lunge", "hinge"]),
      bestOf(["hpush", "vpush"]),
      bestOf(["hpull", "vpull"]),
    ].filter((p): p is Pattern => p !== null);
    // Füllen nach Muskel-Bedarf, ohne Muster zu doppeln; Core kommt ans Ende.
    for (const [m] of ranked) {
      if (patterns.length >= 5) break;
      const cand = MUSCLE_PATTERNS[m].find(
        (p) => p !== "core" && !patterns.includes(p) && hatUebungen(p),
      );
      if (cand) patterns.push(cand);
    }
    patterns.push("core");

    for (const pat of patterns) {
      const ex = pickFromPool(pat, opts, used, lastUsed, avoid);
      if (ex) {
        used.add(ex.id);
        picked.push(ex);
        const { primary } = muscleOf(ex);
        whyById.set(ex.id, whyLine(ex, need.get(primary)));
      }
    }

    reihenfolge = ranked.map(([m]) => m);
  }

  // Zeitbudget anwenden — dieselbe Engine wie bisher.
  const slots: ResolvedSlot[] = picked.map((ex, i) => ({
    ex: { ...ex },
    slotKey: `today:i${i + 1}`,
    pool: sichererPool(ex.pattern, opts),
  }));
  const fitted =
    variant === "normal"
      ? fitToBudget(slots, opts.budgetMin, { protectCore: opts.backSafe }).list
      : slots;

  // Nur Schwerpunkte nennen, die nach Geräte- und Zeitfilter noch vorkommen.
  if (variant === "normal") {
    const muskeln = new Set(fitted.map(({ ex }) => muscleOf(ex).primary));
    const top = reihenfolge.filter((m) => muskeln.has(m)).slice(0, 2).map((m) => MUSCLE_LABEL[m]);
    focus = top.join(" & ") || "Training";
    name = muskeln.size > 2 ? `Ganzkörper · ${focus}` : focus;
    briefing = top.length ? `Heute liegt der Schwerpunkt auf ${top.join(" und ")}.` : "";
    if (opts.backSafe && top.length) briefing += " Achte auf eine schmerzfreie Bewegung.";
  }

  const items: PlannedExercise[] = fitted.map((s, i) => {
    const { primary } = muscleOf(s.ex);
    return {
      id: `i${i + 1}`,
      exerciseId: s.ex.id,
      sets: variant === "exam" ? 3 : s.ex.sets,
      repLow: s.ex.repLow,
      repHigh: s.ex.repHigh,
      why:
        variant === "reset"
          ? "Beruhigt und stabilisiert ohne Last."
          : variant === "exam"
            ? `Testlift für ${MUSCLE_LABEL[primary]} — vertraut und messbar.`
            : (whyById.get(s.ex.id) ?? whyLine(s.ex, undefined)),
      intro: technikTipp(s.ex) || s.ex.cue,
    };
  });

  const date = todayKey();
  return {
    id: `today-${date}-${Date.now() % 100000}`,
    date,
    name,
    focus,
    briefing,
    items,
    source: "fallback",
    variant,
    createdAt: new Date().toISOString(),
    schemaVersion: 1,
  };
}
