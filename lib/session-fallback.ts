import { BEINE, schontMuskeln } from "@/lib/erholung";
import { trainingsbereich } from "@/lib/tagesplan";
import { wochenziel } from "@/lib/wochenziel";
import { istGegenspieler, SUPERSATZ_BUDGET_MIN } from "@/lib/supersaetze";
import type { Plateau } from "@/lib/plateau";
import { eineJeBewegung } from "@/lib/varianten";
import { NUR_LIFE_FITNESS, STUDIO_HANTELN, passtZurSchonung, reqOk } from "@/lib/progression";
import { istHantelUebung } from "@/lib/exercises";
import { technikTipp } from "@/lib/technik";
import { fitToBudget, istGrunduebung } from "@/lib/session-time";
import { muscleOf, MUSCLE_LABEL, MUSCLE_ORDER, volumeTargetFor } from "@/lib/volume";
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
  EquipKey,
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
  ort?: string;
  ortId?: string;
  equip?: readonly EquipKey[];
  wish?: string;
  fokusMuskeln?: Muscle[];
  geschont?: Muscle[];
  plateaus?: readonly Plateau[];
  ruhig?: boolean;
  backSafe?: boolean;
  injuries?: InjuryArea[];
  variant?: SessionVariant;
  /** Vom Nutzer deaktivierte Übungs-Ids — fliegen aus allen Auswahl-Pools.
   *  (Die Reset-Variante behält ihre festen Reha-Ids — Sicherheitsprogramm.) */
  disabled?: string[];
}

/** Letzte Verwendung je Übungs-Id (ms-Timestamp; undefined = nie). */
function lastUsedMap(log: LoggedSession[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of log) {
    const t = new Date(s.date).getTime();
    for (const ex of s.exercises ?? []) {
      if (!Number.isFinite(t) || !ex.sets?.some((satz) => !satz.warmup && Number(satz.reps) > 0)) continue;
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

/** Fokus nur bei offenem Wochenziel und ohne direktes Training in den
 *  letzten 48 Stunden. Das gilt über alle Übungen und Orte hinweg. */
export function muskelBedarf(log: LoggedSession[], allLib: Exercise[], fokusMuskeln: Muscle[] = []) {
  const weekSets = weekMuscleSets(log, allLib);
  const { ziel } = wochenziel(log);
  const since = daysSinceMuscle(log, allLib);
  return new Map(MUSCLE_ORDER.map((m) => {
    const deficit = Math.max(0, volumeTargetFor(m, ziel).min - (weekSets.get(m) ?? 0));
    const days = since.get(m);
    const frisch = days == null || days >= 2;
    const fokus = frisch && deficit > 0 && fokusMuskeln.includes(m);
    // Ein offener Fokus hat Vorrang. Kürzlich trainierte Muskeln erst
    // nach den erholten. Bei der Begründung bleiben die echten Tage erhalten.
    const score = deficit * 2 + Math.min(7, days ?? 7) + (fokus ? 50 : frisch ? 0 : -50);
    return [m, { deficit, days, score, fokus }] as const;
  }));
}

function whyLine(
  ex: Exercise,
  need: { deficit: number; days: number | undefined; fokus: boolean } | undefined,
): string {
  const { primary } = muscleOf(ex);
  const label = MUSCLE_LABEL[primary];
  if (need?.fokus) {
    const n = Math.ceil(need.deficit);
    return `Dein Fokus auf ${label} · Bis zum Wochenziel ${n === 1 ? "fehlt noch ein Satz" : `fehlen noch ${n} Sätze`}.`;
  }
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
  const variant = opts.variant === "reset" && opts.has(NUR_LIFE_FITNESS) ? "normal" : opts.variant ?? "normal";
  const lastUsed = lastUsedMap(opts.log);
  const woche = wochenziel(opts.log);
  const geschont = opts.geschont ?? [];
  const pool = eineJeBewegung(opts.allLib.filter((e) =>
    e.pattern !== "cardio" && !opts.disabled?.includes(e.id) && schontMuskeln(e, geschont) && reqOk(e, opts.has) && passtZurSchonung(e, opts)
  ), opts);
  const prioritaet = new Set<string>();
  const ergaenzungen: Exercise[] = [];
  const used = new Set<string>();
  const byId = new Map(opts.allLib.map((e) => [e.id, e]));

  let name = "Ganzkörper";
  let focus = "Ganzkörper";
  let briefing = "";
  const picked: Exercise[] = [];
  const grundgeruest: Exercise[] = [];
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
      if (ex && schontMuskeln(ex, geschont)) picked.push(ex);
    }
  } else if (variant === "exam") {
    name = "Die Prüfung";
    focus = "Maximalkraft-Test";
    briefing =
      "Testtag: vier Grundmuster, jeweils sauber hochgerampt bis zum schweren Satz. Keine Rekordjagd um jeden Preis — Technik entscheidet.";
    for (const pat of EXAM_PATTERNS) {
      // Fürs Testen zählt Vertrautheit: die zuletzt trainierte Übung des Musters.
      const sorted = pool.filter((e) => e.pattern === pat).sort(
        (a, b) => (lastUsed.get(b.id) ?? 0) - (lastUsed.get(a.id) ?? 0),
      );
      const ex = sorted[0];
      if (ex && !used.has(ex.id)) {
        used.add(ex.id);
        picked.push(ex);
      }
    }
  } else {
    const need = muskelBedarf(opts.log, opts.allLib, opts.fokusMuskeln);
    const muskel = (e: Exercise) => muscleOf(e).primary;
    const bedarf = (e: Exercise) => need.get(muskel(e))!;
    // Bei vier oder mehr Terminen Schwerpunkte aufteilen, sofern beide
    // Regionen genügend Auswahl bieten. Manuelle Fokuswünsche gehen vor.
    const unten = (e: Exercise) => BEINE.includes(muskel(e));
    const unterkoerper = pool.filter(unten);
    const oberkoerper = pool.filter(e => !unten(e) && e.pattern !== "core");
    const verteilt = woche.ziel >= 4 && !opts.ruhig && !(opts.fokusMuskeln?.length) &&
      unterkoerper.length >= 3 && oberkoerper.length >= 3;
    const schwerpunkte = verteilt
      ? pool.filter(e => e.pattern === "core" || unten(e) === (woche.anzahl % 2 === 1))
      : pool;
    const kurz = opts.budgetMin <= SUPERSATZ_BUDGET_MIN && !opts.backSafe && !opts.ruhig;
    const passtAlsPaar = (e: Exercise) => kurz && e.repLow >= 8 &&
      picked.some(p => p.repLow >= 8 && istGegenspieler(p, e));
    const plateau = new Map((opts.plateaus ?? []).map(p => [p.exId, p]));
    const eingeplant = new Set<Muscle>();
    const muster = new Set<Pattern>();
    // Bei gleichem Bedarf im Studio mit einer Maschine beginnen und Hanteln
    // einstreuen. Die Reihenfolge im Katalog würde sonst nur Hanteln liefern.
    const mitHanteln = opts.has(STUDIO_HANTELN);
    let hanteln = 0;
    const passtZurAuswahl = (e: Exercise) =>
      Number(mitHanteln && istHantelUebung(e) === (picked.length >= 3 * hanteln + 2));
    // Maßgeblich ist der tatsächliche Hauptmuskel. So verwechselt die
    // Planung z. B. Adduktion und Beinbeuger im selben Muster nicht.
    const nachBedarf = (a: Exercise, b: Exercise) =>
      Number(bedarf(b).fokus) - Number(bedarf(a).fokus) ||
      Number(passtAlsPaar(b)) - Number(passtAlsPaar(a)) ||
      bedarf(b).score - bedarf(a).score ||
      Number(muster.has(a.pattern)) - Number(muster.has(b.pattern)) ||
      Number(istGrunduebung(b)) - Number(istGrunduebung(a)) ||
      passtZurAuswahl(b) - passtZurAuswahl(a) ||
      (lastUsed.get(a.id) ?? 0) - (lastUsed.get(b.id) ?? 0);
    const nimm = (ex?: Exercise) => {
      if (!ex) return;
      if (bedarf(ex).fokus && !eingeplant.has(muskel(ex))) prioritaet.add(ex.id);
      eingeplant.add(muskel(ex));
      muster.add(ex.pattern);
      if (istHantelUebung(ex)) hanteln++;
      picked.push(ex);
    };
    // Der sitzende Rückenstrecker teilt das Hüftmuster mit Beinübungen,
    // kann sie aber nicht ersetzen, etwa bei einem kurzen Ganzkörperplan.
    const hauptuebung = (beine: boolean, ...patterns: Pattern[]) =>
      nimm(schwerpunkte.filter((e) => unten(e) === beine && patterns.includes(e.pattern)).sort(nachBedarf)[0]);
    hauptuebung(true, "squat", "lunge", "hinge");
    hauptuebung(false, "hpush", "vpush");
    hauptuebung(false, "hpull", "vpull");
    grundgeruest.push(...picked);
    // Ein bis zwei Termine: alle großen Bereiche erreichen, dann die
    // Gegenbewegung für die Beine berücksichtigen, bevor Zubehör folgt.
    if (woche.ziel <= 2 && !opts.fokusMuskeln?.length && picked.some(unten)) {
      const gegenspieler = muskel(picked.find(unten)!) === "quads" ? "hamstrings" : "quads";
      nimm(schwerpunkte.filter(e => muskel(e) === gegenspieler).sort(nachBedarf)[0]);
    }
    while (picked.length < 5) {
      const ex = schwerpunkte.filter((e) => e.pattern !== "core" && !eingeplant.has(muskel(e))).sort(nachBedarf)[0];
      if (!ex) break;
      nimm(ex);
    }
    nimm(pool.filter((e) => e.pattern === "core").sort(nachBedarf)[0]);

    // Bei wenig Zeit möglichst Unterkörper, Druck und Zug erhalten.
    // Ein ausdrücklich gewählter Schwerpunkt darf einen dieser Plätze einnehmen.
    const frei = opts.backSafe && picked.some((e) => e.pattern === "core") ? 2 : 3;
    for (const e of grundgeruest) {
      if (prioritaet.size >= frei) break;
      prioritaet.add(e.id);
    }

    // Bei viel Zeit zuerst weitere Muskelgruppen berücksichtigen. Keine
    // Extras für gerade trainierte oder bereits ausreichend versorgte Muskeln.
    const reste = schwerpunkte.filter((e) => !picked.includes(e) && bedarf(e).score > 0 && bedarf(e).deficit > 0)
      .sort(nachBedarf);
    for (const e of reste) {
      if (eingeplant.has(muskel(e))) continue;
      ergaenzungen.push(e);
      eingeplant.add(muskel(e));
    }
    for (const e of reste) {
      if (ergaenzungen.some((x) => muskel(x) === muskel(e))) continue;
      ergaenzungen.push(e);
    }
    for (const e of [...picked, ...ergaenzungen]) {
      const p = plateau.get(e.id);
      whyById.set(e.id, p ? p.tipp : whyLine(e, bedarf(e)));
    }
    reihenfolge = [...MUSCLE_ORDER].sort((a, b) => need.get(b)!.score - need.get(a)!.score);
  }

  // Zeitbudget anwenden — dieselbe Engine wie bisher.
  const slots: ResolvedSlot[] = picked.map((ex, i) => ({
    ex: opts.ruhig ? { ...ex, sets: Math.min(3, ex.sets) } : { ...ex },
    slotKey: `today:i${i + 1}`,
    pool: pool.filter((e) => e.pattern === ex.pattern),
  }));
  const fitted =
    variant === "normal"
      ? fitToBudget(slots, opts.budgetMin, { protectCore: opts.backSafe, prioritaet, ergaenzungen, nurKuerzen: opts.ruhig }).list
      : slots;

  // Nur Schwerpunkte nennen, die nach Geräte- und Zeitfilter noch vorkommen.
  if (variant === "normal") {
    const muskeln = new Set(fitted.map(({ ex }) => muscleOf(ex).primary));
    const top = reihenfolge.filter((m) => muskeln.has(m)).slice(0, 2).map((m) => MUSCLE_LABEL[m]);
    focus = top.join(" & ") || "Training";
    name = muskeln.size > 1 ? `${trainingsbereich(muskeln)} · ${focus}` : focus;
    briefing = top.length ? `Heute liegt der Schwerpunkt auf ${top.join(" und ")}.` : "";
    if (top.length && woche.ziel <= 2 && grundgeruest.length === 3 &&
        grundgeruest.every(e => fitted.some(s => s.ex.id === e.id))) {
      briefing += woche.ziel === 1
        ? " An deinem Krafttag kombinierst du Beine, Drücken und Ziehen."
        : " Bei zwei Krafttagen verteilen wir die großen Muskelgruppen auf beide Termine.";
    } else if (top.length && woche.ziel >= 4 && trainingsbereich(muskeln) !== "Ganzkörper") {
      briefing += " Bei deinem Rhythmus wechseln die Schwerpunkte von Training zu Training.";
    }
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
    fokusMuskeln: opts.fokusMuskeln,
    geschont,
    wochenziel: woche.ziel,
    variant,
    createdAt: new Date().toISOString(),
    schemaVersion: 1,
  };
}
