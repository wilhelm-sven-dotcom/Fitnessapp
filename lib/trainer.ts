/**
 * ATLAS — die überwachende Trainer-Intelligenz.
 *
 * Eine REIN DETERMINISTISCHE Synthese-Schicht über dem gesamten Stack
 * (advisor · fatigue · periodization · readiness · set-plan · records ·
 * volume · balance · cardio): sie verdichtet alle Signale zu EINER
 * Tages-Direktive, einer Wochen-Mission mit Metern, einer kompakten "Wache"
 * und Live-Reaktionen im Training. Kein LLM-Call, kein Netz, kein Zufall zur
 * Laufzeit — der Seed ist der Kalendertag, damit ATLAS pro Tag mit EINER
 * Stimme spricht und Tests reproduzierbar sind.
 *
 * ATLAS gibt nie medizinischen Rat: der Rücken-Pfad transportiert nur die
 * bestehende "ärztlich abklären"-Routung des Advisors.
 */
import type { Plateau } from "@/lib/plateau";
import { krafttageDerWoche, wochenziel } from "@/lib/wochenziel";
import { schontMuskeln } from "@/lib/erholung";
import { balanceRatios } from "@/lib/balance";
import type { CardioLevel } from "@/lib/coaching";
import { stufeHoch } from "@/lib/progression";
import { technikTipp } from "@/lib/technik";
import { fmtGewicht, fmtKg, fmtPct, isoWeek } from "@/lib/format";
import { stufeFuerUebung } from "@/lib/active-session";
import { gespeicherteZiele, kraftprognose, kraftreihen, zielPasst, zielUebung } from "@/lib/kraftziel";
import type { FatigueState } from "@/lib/fatigue";
import type { PhaseState } from "@/lib/periodization";
import { band, type ReadinessScale } from "@/lib/readiness";
import {
  beatsRecord,
  exerciseRecords,
  setMetric,
  weeklyPrs,
  type ExRecord,
} from "@/lib/records";
import { weeklySetCount, type WeeklySetStats } from "@/lib/set-plan";
import { isFilled, weeklyStreak, workSets } from "@/lib/stats";
import {
  MUSCLE_LABEL,
  muscleOf,
  volumeTargetFor,
  underservedMuscles,
  VOLUME_TARGET,
  weeklyMuscleVolume,
  type MuscleVolume,
} from "@/lib/volume";
import { TAG_MS, weekStartMon } from "@/lib/zeit";
import type {
  AppSettings,
  CardioSession,
  Exercise,
  GymProfile,
  LastPerf,
  LoggedSession,
  Muscle,
  Prescription,
  Readiness,
  ResolvedSlot,
  SetEntry,
  Template,
} from "@/lib/types";

/* ────────────────────────── Typen ────────────────────────── */

export type DirectiveKind =
  | "back-doctor"
  | "back-reset"
  | "deload"
  | "deload-active"
  | "readiness"
  | "fatigue"
  | "phase"
  | "plateau"
  | "muscle-focus"
  | "pr-chance"
  | "streak"
  | "push"
  | "first";

export interface TrainerDirective {
  kind: DirectiveKind;
  severity: "urgent" | "warn" | "info";
  /** Der Befehl — EIN Satz, du-Form. */
  text: string;
  /** Die Begründung — EIN kurzer Satz, wo möglich mit echter Zahl. */
  reason: string;
  exId?: string;
  muscle?: Muscle;
}

export interface MissionTargets {
  adaptiv?: boolean;
  weekKey: string; // ISO-Montag "2026-06-29" — friert die Woche ein
  kw: number;
  sessionsTarget: number;
  setsTarget: number;
  focusMuscle?: Muscle;
  focusTarget?: number;
  prExId?: string;
  prExName?: string;
}

export interface MissionMeter {
  id: "sessions" | "sets" | "focus" | "pr";
  label: string;
  current: number;
  target: number;
  pct: number; // 0..1 geclampt
  done: boolean;
}

export interface TrainerMission {
  targets: MissionTargets;
  meters: MissionMeter[];
  pct: number; // Mittel der Meter
  headline: string; // "Mission KW 27"
}

export interface WatchSignal {
  id: "last" | "phase" | "balance" | "serie" | "cardio" | "prognose";
  label: string; // mono-uppercase im UI
  value: string;
  tone: "ok" | "watch" | "alert";
}

export interface TrainerState {
  directive: TrainerDirective;
  mission: TrainerMission;
  watch: WatchSignal[];
  statusLine: string;
}

export interface TrainerInput {
  activeGym?: GymProfile | null;
  exerciseNotes?: Record<string, string>;
  nurStudio?: boolean;
  hantelStep?: number;
  log: LoggedSession[];
  allLib: Exercise[];
  settings: AppSettings;
  cardio: CardioSession[];
  muscleVolumes: MuscleVolume[];
  fatigue: FatigueState;
  phase: PhaseState;
  weekSets: WeeklySetStats;
  seeDoctor: boolean;
  /** Letzte Einheit mit roter Rücken-Ampel (EIN Signal — zwei = seeDoctor). */
  lastBackRed?: boolean;
  /** Manueller „Rücken heute schonen"-Schalter aktiv. */
  backSpareToday?: boolean;
  todayReadiness: Readiness | null;
  cardioLevel: CardioLevel;
  recTpl: Template;
  recList: ResolvedSlot[];
  estimatedMin: number;
  weekCount: number;
  weekTarget?: number;
  geschont?: readonly Muscle[];
  plateaus?: readonly Plateau[];
  daysAgo: number | null;
  /** PR BD: persistierte (eingefrorene) Wochenziele — sonst frisch generiert. */
  storedTargets?: MissionTargets;
  ref?: Date;
  seed?: number;
}

/* ────────────────────────── Helfer ────────────────────────── */

function pick<T>(pool: T[], seed: number): T {
  const n = pool.length;
  return pool[((seed % n) + n) % n];
}

const daySeed = (ref: Date) => Math.floor(ref.getTime() / TAG_MS);

/** Montag der Woche als lokaler ISO-Datums-Key ("2026-06-29"). */
export function weekKeyOf(ref: Date = new Date()): string {
  const m = weekStartMon(ref);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${m.getFullYear()}-${p(m.getMonth() + 1)}-${p(m.getDate())}`;
}

/** ISO-Kalenderwoche — kanonisch in lib/format.ts, hier für Alt-Importe re-exportiert. */
export { isoWeek };

interface PrChance {
  exId: string;
  name: string;
  /** Letzte Leistung relativ zur Bestmarke (z. B. 0.96). */
  ratio: number;
  recordLabel: string;
}

/** Beste Kennzahl der LETZTEN Session mit dieser Übung (gleiche Metrik wie ExRecord). */
function lastBestMetric(log: LoggedSession[], ex: Exercise): number {
  for (let i = log.length - 1; i >= 0; i--) {
    const se = (log[i].exercises ?? []).find((e) => e.id === ex.id);
    if (!se) continue;
    const sets = workSets(se.sets ?? []).filter(isFilled);
    if (!sets.length) continue;
    return Math.max(...sets.map((s) => setMetric(ex, s)));
  }
  return 0;
}

/** Übung im heutigen Plan, die nahe an ihrer Bestmarke steht (≥94 %). */
function prChance(
  log: LoggedSession[],
  recList: ResolvedSlot[],
): PrChance | null {
  if (!log.length) return null;
  const records = new Map(exerciseRecords(log).map((r) => [r.exId, r]));
  let best: PrChance | null = null;
  for (const { ex } of recList) {
    if (ex.pattern === "cardio") continue;
    const rec = records.get(ex.id);
    // Nur Gewichts-Bestmarken jagen: Halte-/Wdh-Übungen "tangieren" ihre
    // Bestmarke fast jede Einheit — das wäre eine Dauer-Direktive ohne Wert.
    if (!rec || rec.best <= 0 || rec.kind !== "weight") continue;
    const last = lastBestMetric(log, ex);
    if (last <= 0) continue;
    const ratio = last / rec.best;
    if (ratio >= 0.94 && (!best || ratio > best.ratio)) {
      best = { exId: ex.id, name: ex.name, ratio, recordLabel: rec.label };
    }
  }
  return best;
}


/* ────────────────────── Direktiven-Kaskade ────────────────────── */

function directiveFor(input: TrainerInput, ref: Date, seed: number): TrainerDirective {
  const {
    log, fatigue, phase, muscleVolumes, seeDoctor,
    todayReadiness, recTpl, recList, estimatedMin, weekCount,
  } = input;

  // 1 · Rücken → nur Routing, nie Rat.
  if (seeDoctor) {
    return {
      kind: "back-doctor",
      severity: "urgent",
      text: pick(["Stopp — erst abklären.", "Heute kein Zug nach vorn — abklären."], seed),
      reason:
        "Zwei rote Rücken-Signale in Folge. Arzt oder Physio, dann greifen wir wieder an.",
    };
  }

  // 1b · Rücken meldet sich (EIN rotes Signal oder Schonmodus, kein Arztfall)
  //      → gewichtsfreier Reset statt Eisen. Rücken schlägt Deload/Volumen.
  if (input.lastBackRed || input.backSpareToday) {
    if (input.nurStudio) {
      return {
        kind: "back-reset",
        severity: "warn",
        text: "Heute den Rücken schonen.",
        reason: "Trainiere nur schmerzfrei. Lass belastende Maschinen aus und pausiere bei Beschwerden.",
      };
    }
    return {
      kind: "back-reset",
      severity: "warn",
      text: pick(
        ["Heute Rücken-Reset — Stabilität statt Eisen.", "Reset-Tag: Rumpf arbeiten lassen, Last weglassen."],
        seed,
      ),
      reason: input.lastBackRed
        ? "Letzte Einheit ‚rot': gewichtsfrei stabilisieren, morgen wieder angreifen."
        : "Schonmodus aktiv — der Rücken arbeitet heute mit, ohne zu tragen.",
    };
  }

  // 2a · Entlastung anbieten. Erst die Bestätigung ändert den Plan.
  if (phase.due) {
    return {
      kind: "deload",
      severity: "info",
      text: "Eine leichtere Woche könnte dir guttun.",
      reason: phase.reason,
    };
  }

  // 2b · Deload läuft.
  if (phase.phase === "entlastung") {
    return {
      kind: "deload-active",
      severity: "info",
      text: "Entlastungswoche — leicht bleiben.",
      reason: phase.focus,
    };
  }

  // 3 · Tagesform niedrig.
  if (todayReadiness && band(todayReadiness.score) === "low") {
    return {
      kind: "readiness",
      severity: "warn",
      text: pick(["Heute leicht. Kein Ego.", "Volumen runter, Technik hoch."], seed),
      reason: "Tagesform niedrig — gleiche Übungen, weniger Last, saubere Ausführung.",
    };
  }

  // 4 · Ermüdung hoch.
  if (fatigue.enough && fatigue.band === "hoch") {
    return {
      kind: "fatigue",
      severity: "warn",
      text: pick(["Runter vom Gas.", "Last kappen — heute kurz und sauber."], seed),
      reason: `Akutlast ${fatigue.ratio.toFixed(1).replace(".", ",")}× über deinem Vier-Wochen-Schnitt.`,
    };
  }

  // 5 · Beim Wiedereinstieg weder versäumte Sätze noch Rekorde nachholen.
  if (phase.returning) {
    return {
      kind: "phase",
      severity: "info",
      text: "Heute in Ruhe ins Training finden.",
      reason: phase.focus,
    };
  }

  const plateau = input.plateaus?.find(p =>
    recList.some(({ ex }) => ex.id === p.exId && schontMuskeln(ex, input.geschont)));
  if (plateau) {
    return {
      kind: "plateau", severity: "info", exId: plateau.exId,
      text: `${plateau.name} · ${plateau.tipp}`,
      reason: plateau.grund,
    };
  }
  if (input.geschont?.length && recList.length === 0) {
    return {
      kind: "readiness", severity: "info", text: "Gib dir Zeit zur Erholung.",
      reason: "Prüfe vor der nächsten Einheit unter Muskelerholung, wie sich die beanspruchten Muskeln anfühlen.",
    };
  }
  // 6 · Nur einen Fokus nennen, der heute wirklich im Plan steht.
  const under = underservedMuscles(muscleVolumes).filter(m => !input.geschont?.includes(m.muscle)
    && recList.some(({ ex }) => muscleOf(ex).primary === m.muscle));
  if (weekCount >= 1 && under.length > 0) {
    const m = under[0];
    return {
      kind: "muscle-focus",
      severity: "info",
      text: pick(
        [`Heute ${MUSCLE_LABEL[m.muscle]} priorisieren.`, `${MUSCLE_LABEL[m.muscle]} zuerst — der Rest folgt.`],
        seed,
      ),
      reason: `${m.sets % 1 === 0 ? m.sets : m.sets.toFixed(1).replace(".", ",")} von ${m.ziel?.min ?? volumeTargetFor(m.muscle, input.weekTarget).min} Sätzen für diese Woche. Wähle eine Last, die du kontrollieren kannst.`,
      muscle: m.muscle,
    };
  }

  // 7 · Rekord-Chance.
  const chance = prChance(log, recList.filter(({ ex }) => schontMuskeln(ex, input.geschont)));
  if (chance) {
    return {
      kind: "pr-chance",
      severity: "info",
      text: pick(["Heute fällt ein Rekord.", "Bestmarke in Reichweite — nimm sie mit."], seed),
      reason: `${chance.name}: letzte Einheit bei ${fmtPct(chance.ratio)} deines Rekords ${chance.recordLabel}.`,
      exId: chance.exId,
    };
  }

  // 8 · Serie verteidigen (Do–So, noch nichts trainiert).
  const streak = weeklyStreak(log, ref);
  if (weekCount === 0 && streak > 0 && [4, 5, 6, 0].includes(ref.getDay())) {
    return {
      kind: "streak",
      severity: "info",
      text: "Serie sichern — heute zählt.",
      reason: `${streak} ${streak === 1 ? "Woche" : "Wochen"} Konstanz, diese Woche noch keine Einheit.`,
    };
  }

  // 9 · Default.
  if (log.length === 0) {
    return {
      kind: "first",
      severity: "info",
      text: "Die erste Einheit wartet. Trag deine Sätze ein, damit ich den nächsten Plan anpassen kann.",
      reason: `${recTpl.name}, rund ${estimatedMin} Minuten — danach stelle ich deine Ziele schärfer.`,
    };
  }
  return {
    kind: "push",
    severity: "info",
    text: pick(
      [
        `${recTpl.name}. ${estimatedMin} Minuten, volle Aufmerksamkeit.`,
        `Plan steht: ${recTpl.name}. Abliefern.`,
        `${recList.length} Übungen. Keine davon verschenken.`,
      ],
      seed,
    ),
    reason: pick(
      [
        "Alles im grünen Bereich — Progression ist heute der Auftrag.",
        "Signale sauber. Der nächste Schritt gehört dir.",
      ],
      seed,
    ),
  };
}

/* ────────────────────────── Mission ────────────────────────── */

export function generateMissionTargets(
  input: TrainerInput,
  ref: Date = input.ref ?? new Date(),
): MissionTargets {
  const tage = input.weekTarget ?? wochenziel(input.log, ref).ziel;
  const verfuegbar = new Set(input.allLib.map(ex => muscleOf(ex).primary));
  const under = underservedMuscles(input.muscleVolumes)
    .filter(m => verfuegbar.has(m.muscle) && !input.geschont?.includes(m.muscle));
  const chance = input.phase.due || input.phase.returning || input.phase.phase === "entlastung" ? null :
    prChance(input.log, input.recList.filter(({ ex }) =>
      schontMuskeln(ex, input.geschont) && !input.plateaus?.some(p => p.exId === ex.id)));
  return {
    adaptiv: true,
    weekKey: weekKeyOf(ref),
    kw: isoWeek(ref),
    sessionsTarget: tage,
    setsTarget: input.weekSets.target,
    focusMuscle: under[0]?.muscle,
    focusTarget: under.length ? volumeTargetFor(under[0].muscle, tage).min : undefined,
    prExId: chance?.exId,
    prExName: chance?.name,
  };
}

export function missionProgress(
  targets: MissionTargets,
  input: TrainerInput,
): TrainerMission {
  const ref = input.ref ?? new Date();
  const meters: MissionMeter[] = [];
  const meter = (
    id: MissionMeter["id"],
    label: string,
    current: number,
    target: number,
  ) => {
    const pct = target > 0 ? Math.max(0, Math.min(1, current / target)) : 0;
    meters.push({ id, label, current, target, pct, done: current >= target });
  };

  meter("sessions", "Krafttage", input.weekCount, input.weekTarget ?? targets.sessionsTarget);
  if (input.phase.phase === "entlastung" || input.phase.due || input.phase.returning) {
    // Gespeicherte Wochenziele bleiben erhalten, stehen aber heute im Hintergrund.
    return { targets, meters, pct: meters[0].pct, headline: `Krafttage KW ${targets.kw}` };
  }
  meter("sets", "Sätze", input.weekSets.collected, targets.setsTarget);
  if (targets.focusMuscle && targets.focusTarget && !input.geschont?.includes(targets.focusMuscle)) {
    const sets =
      input.muscleVolumes.find((m) => m.muscle === targets.focusMuscle)?.sets ?? 0;
    meter("focus", MUSCLE_LABEL[targets.focusMuscle], Math.round(sets), targets.focusTarget);
  }
  if (targets.prExId && !input.plateaus?.some(p => p.exId === targets.prExId) &&
      input.allLib.some(ex => ex.id === targets.prExId && schontMuskeln(ex, input.geschont))) {
    meter("pr", "Rekord", Number(weeklyPrs(input.log, ref).some(p => p.exId === targets.prExId)), 1);
  }

  const pct = meters.length
    ? meters.reduce((a, m) => a + m.pct, 0) / meters.length
    : 0;
  return { targets, meters, pct, headline: `Mission KW ${targets.kw}` };
}

/* ────────────────────────── Wache ────────────────────────── */

function watchFor(input: TrainerInput): WatchSignal[] {
  const { fatigue, phase, muscleVolumes, log, cardioLevel } = input;

  const last: WatchSignal = !fatigue.enough
    ? { id: "last", label: "Last", value: "baut auf", tone: "ok" }
    : fatigue.band === "hoch"
      ? { id: "last", label: "Last", value: "hoch", tone: "alert" }
      : fatigue.band === "erhöht"
        ? { id: "last", label: "Last", value: "erhöht", tone: "watch" }
        : { id: "last", label: "Last", value: fatigue.band, tone: "ok" };

  const phaseSig: WatchSignal = phase.due
    ? { id: "phase", label: "Phase", value: "Entlastung möglich", tone: "watch" }
    : {
        id: "phase",
        label: "Phase",
        value: phase.title.replace("-Phase", ""),
        tone: "ok",
      };

  const ratios = balanceRatios(muscleVolumes);
  const active = ratios.filter((r) => r.a + r.b > 0);
  const worst = active
    .filter((r) => r.status === "skewed")
    .sort((a, b) => Math.abs(b.skew) - Math.abs(a.skew))[0];
  const balance: WatchSignal = !active.length
    ? { id: "balance", label: "Balance", value: "ruhig", tone: "ok" }
    : worst
      ? {
          id: "balance",
          label: "Balance",
          value: `${worst.skew > 0 ? worst.aLabel : worst.bLabel}-lastig`,
          tone: "watch",
        }
      : { id: "balance", label: "Balance", value: "ausgeglichen", tone: "ok" };

  const streak = weeklyStreak(log, input.ref);
  const serie: WatchSignal =
    streak > 0
      ? { id: "serie", label: "Serie", value: `${streak} Wo`, tone: "ok" }
      : log.length > 0
        ? { id: "serie", label: "Serie", value: "0 Wo", tone: "watch" }
        : { id: "serie", label: "Serie", value: "—", tone: "ok" };

  const cardio: WatchSignal =
    cardioLevel === "spare"
      ? { id: "cardio", label: "Cardio", value: "Beine schonen", tone: "watch" }
      : cardioLevel === "ease"
        ? { id: "cardio", label: "Cardio", value: "locker rein", tone: "watch" }
        : { id: "cardio", label: "Cardio", value: "frei", tone: "ok" };

  const out: WatchSignal[] = [last, phaseSig, balance, serie, cardio];

  // Dasselbe persönliche Arbeitsgewicht wie im Fortschritt. Keine geschätzte
  // Einwiederholungsleistung als naheliegendes Trainingsgewicht ausgeben.
  const { activeGym } = input;
  const ziel = gespeicherteZiele(input.settings).find(z =>
    z.ortId === (activeGym?.id ?? input.settings.activeGymId) && input.allLib.some(e =>
      e.id === z.exId && zielUebung(e) && (!activeGym || zielPasst(z, e, activeGym))));
  const ex = ziel && input.allLib.find(e => e.id === ziel.exId);
  if (ziel && ex && !ex.custom && schontMuskeln(ex, input.geschont)) {
    const daten = kraftreihen(log, ziel.ortId, new Set([ex.id]), input.ref);
    const schritt = stufeFuerUebung(ex, { weightStep: input.settings.weightStep, hantelStep: input.hantelStep });
    const { stand } = kraftprognose(ex, daten.get(ex.id) ?? [], ziel, schritt, {
      ...input,
      backSafeActive: input.backSpareToday || input.lastBackRed || input.seeDoctor,
    });
    if (stand.wochen || stand.erreicht) out.push({
      id: "prognose",
      label: "Kraftziel",
      value: `${ex.name} · ${fmtGewicht(ziel.kg)} kg × ${ziel.wdh} · ${stand.hinweis}`,
      tone: "ok",
    });
  }

  return out;
}

/* ────────────────────────── State ────────────────────────── */

export function trainerState(input: TrainerInput): TrainerState {
  const ref = input.ref ?? new Date();
  const seed = input.seed ?? daySeed(ref);

  const directive = directiveFor(input, ref, seed);
  const targets = input.storedTargets ?? generateMissionTargets(input, ref);
  const mission = missionProgress(targets, input);
  const watch = watchFor(input);

  const statusLine =
    input.log.length === 0
      ? "Ich lerne dich noch kennen — ab der ersten Einheit wird es genauer."
      : pick(
          [
            `Alles im Blick — ${input.weekCount}/${targets.sessionsTarget} Krafttage erfasst.`,
            "Ich nutze deine Einträge für den nächsten Plan.",
            `Mission bei ${fmtPct(mission.pct)} — Kurs halten.`,
            "Signale laufen. Ich melde mich, wenn etwas kippt.",
          ],
          seed,
        );

  return { directive, mission, watch, statusLine };
}

/* ─────────────────── Session-Debrief (nach dem Speichern) ─────────────────── */

/**
 * Drei Zeilen Urteil zur eben gespeicherten Einheit — Urteil, Beobachtung,
 * Fokus für die nächste Einheit. Deterministisch (Seed = Tag der Einheit,
 * ein Debrief schreibt sich nie um), mit echten Zahlen aus der Session.
 */
export function sessionDebrief(opts: {
  session: LoggedSession;
  /** Log INKLUSIVE der eben gespeicherten Einheit. */
  log: LoggedSession[];
  allLib: Exercise[];
  summary: { sets: number; tonnage: number; prs: number; weekSets: number; weekTarget: number };
  readiness?: Readiness | null;
}): string[] {
  const { session, log, allLib, summary } = opts;
  const seed = daySeed(new Date(session.date));
  const t = fmtKg(Math.round(summary.tonnage / 100) / 10);
  const saetze = `${summary.sets} ${summary.sets === 1 ? "Satz" : "Sätze"}`;
  if (session.backTraffic === "red") {
    return [
      `${saetze} gespeichert. Lass es für heute dabei.`,
      "Ich berücksichtige deinen unteren Rücken bei der nächsten Einheit.",
      "Lass anhaltende, wiederkehrende oder ins Bein ausstrahlende Beschwerden abklären.",
    ];
  }

  // ① Das Urteil.
  const line1 = session.isExam
    ? summary.prs > 0
      ? `Prüfung bestanden — ${summary.prs === 1 ? "ein neuer Rekord" : `${summary.prs} neue Rekorde`}. Deine Prognosen sind neu gesetzt.`
      : "Prüfung abgelegt — Standort vermessen. Ab hier zählt der nächste Zyklus."
    : session.isBackReset
    ? pick(
        [
          `${saetze} für deine Rumpfstabilität abgeschlossen.`,
          `${saetze} für deinen Rücken-Reset gespeichert.`,
        ],
        seed,
      )
    : session.isDeload
    ? pick(
        [
          `Entlastung sauber gefahren — ${saetze}, bewusst leicht.`,
          `Deload nach Plan: ${saetze}, der Körper dankt es dir nächste Woche.`,
        ],
        seed,
      )
    : summary.prs > 0
      ? pick(
          [
            `${saetze}, ${t} ${t === "1" ? "Tonne" : "Tonnen"} — und ${summary.prs === 1 ? "ein Rekord" : `${summary.prs} Rekorde`}. Starker Auftritt.`,
            `${summary.prs === 1 ? "Rekord gefallen" : `${summary.prs} Rekorde gefallen`} — dazu ${saetze}, ${t} t bewegt.`,
          ],
          seed,
        )
      : pick(
          [
            `Geliefert: ${saetze}, ${t} ${t === "1" ? "Tonne" : "Tonnen"} bewegtes Eisen.`,
            `${saetze} im Buch, ${t} t Eisen — solide Schicht.`,
          ],
          seed,
        );

  // ② Die Beobachtung (Rücken > Readiness > Grenze > Wochenstand).
  const rirs = (session.exercises ?? []).flatMap((e) =>
    workSets(e.sets ?? [])
      .filter(isFilled)
      .map((s) => s.rir)
      .filter((r): r is number => r != null),
  );
  const avgRir = rirs.length ? rirs.reduce((a, b) => a + b, 0) / rirs.length : null;
  const line2 =
    opts.readiness && band(opts.readiness.score) === "low"
        ? "Trotz mäßiger Bereitschaft durchgezogen — das zählt doppelt."
        : avgRir != null && avgRir < 1
          ? "Du warst nah an der Grenze — Mut ja, aber lass meist einen im Tank."
          : pick(
              [
                `Die Woche steht bei ${summary.weekSets}/${summary.weekTarget} Sätzen.`,
                `Wochenstand: ${summary.weekSets} von ${summary.weekTarget} Sätzen eingefahren.`,
              ],
              seed + 1,
            );

  // ③ Der Fokus für die nächste Einheit.
  const under = underservedMuscles(weeklyMuscleVolume(log, allLib));
  const line3 = under[0]
    ? pick(
        [
          `Nächste Einheit: ${MUSCLE_LABEL[under[0].muscle]} zuerst — da fehlt Volumen.`,
          `Fokus fürs nächste Mal: ${MUSCLE_LABEL[under[0].muscle]}.`,
        ],
        seed + 2,
      )
    : pick(
        [
          "Nächster Termin steht — dein Schatten von heute wartet schon.",
          "Kurs halten: gleiche Präzision, eine Stufe mehr.",
        ],
        seed + 2,
      );

  return [line1, line2, line3];
}

/* ─────────────────── Live-Zeile (Workout, PR BC) ─────────────────── */

export interface LiveLine {
  text: string;
  tone: "ok" | "watch" | "push";
  /** Auslöser — fürs Voice-Gating (Rekord spricht schon die Rekord-Feier). */
  kind: "record" | "chase" | "shadow" | "rir" | "readiness" | "presc" | "motivate";
}

export function liveLine(opts: {
  ex: Exercise;
  sets: SetEntry[];
  presc: Prescription;
  record: ExRecord | null;
  readiness: ReadinessScale;
  weightStep?: number;
  /** Letzte Leistung der Übung — fürs Schattenrennen (Überhol-Kommentar). */
  lastPerf?: LastPerf | null;
  seed?: number;
}): LiveLine | null {
  const { ex, sets, presc, record, readiness } = opts;
  const seed = opts.seed ?? daySeed(new Date());
  if (ex.pattern === "cardio") return null;

  const filled = (sets ?? []).filter((s) => !s.warmup && isFilled(s));

  // Erschöpfung und Schonung haben Vorrang vor Rekordjagd und Motivation.
  const lastSet = filled[filled.length - 1];
  if (lastSet && (lastSet.rir === 0 || lastSet.intensity === 5)) {
    const leichter = ex.id === "assisted_chin" || ex.id === "assisted_dip"
      ? "Mehr Gegengewicht erleichtert die Bewegung."
      : ex.unit === "Sek" ? "Verkürze bei Bedarf die Haltezeit."
      : ex.weighted ? "Reduziere bei Bedarf das Gewicht." : "Plane weniger Wiederholungen ein.";
    return { text: `Du warst am Limit. ${leichter}`, tone: "watch", kind: "rir" };
  }
  if (readiness.loadMult < 1 || readiness.cap || presc.reason === "lighter") {
    const tipp = technikTipp(ex);
    return {
      text: `Heute ruhig einsteigen. ${tipp || "Lass etwas Kraft in Reserve."}`,
      tone: "ok", kind: "readiness",
    };
  }

  // ① Rekord gefallen.
  if (record && lastSet && beatsRecord(ex, lastSet, record)) {
    return {
      text: pick(["Neuer Rekord. Den nimmt dir keiner.", "Rekord! Genau dafür trainierst du."], seed),
      tone: "push",
      kind: "record",
    };
  }

  // ①′ Schattenrennen: der eben gefüllte Satz schlägt den Schatten-Satz an
  //    DERSELBEN Satz-Position der letzten Leistung. Gepaart wird über die
  //    Position im Satzplan (nicht über die Füll-Reihenfolge) — sonst meldet
  //    eine Lücke im Protokoll den falschen "Satz N".
  if (opts.lastPerf) {
    const shadow = workSets(opts.lastPerf.sets).filter(isFilled);
    const work = (sets ?? []).filter((s) => !s.warmup);
    let i = -1;
    for (let k = 0; k < work.length; k++) if (isFilled(work[k])) i = k;
    const last = i >= 0 ? work[i] : undefined;
    if (last && shadow[i]) {
      const now = setMetric(ex, last);
      const then = setMetric(ex, shadow[i]);
      if (now > then) {
        // Einheit an jede Zahl — „20×40“ liest sich sonst je nach Gewohnheit
        // als 20 Wiederholungen mit 40 kg statt umgekehrt.
        const lbl = (s: SetEntry) =>
          ex.unit === "Sek"
            ? `${s.reps} s`
            : s.weight !== "" && s.weight != null
              ? `${s.weight} kg × ${s.reps} Wdh`
              : `${s.reps} Wdh`;
        return {
          text: pick(
            [
              `Satz ${i + 1}: ${lbl(last)} — dein Schatten hatte ${lbl(shadow[i])}. Überholt.`,
              `Schatten geschlagen — ${lbl(last)} gegen ${lbl(shadow[i])} in Satz ${i + 1}.`,
            ],
            seed + i,
          ),
          tone: "push",
          kind: "shadow",
        };
      }
    }
  }

  // ② Rekordjagd: Vorschlag nahe am Bestwert.
  if (record && record.kind === "weight" && presc.suggestedWeight) {
    const gap = record.best - setMetric(ex, {
      weight: String(presc.suggestedWeight),
      reps: presc.r || "8",
    } as SetEntry);
    if (gap > 0 && gap <= record.best * 0.06) {
      return {
        text: `Rekord ${record.label} in Reichweite — greif zu.`,
        tone: "push",
        kind: "chase",
      };
    }
  }

  // ③ Die Stufe richtet sich nach dem Ort. Bei großem Sprung oder
  // fehlender Last lieber die Ausführung festigen.
  if (lastSet && lastSet.rir != null && lastSet.rir >= 4) {
    const w = Number(lastSet.weight);
    const next = stufeHoch(w, opts.weightStep);
    const text = Number(lastSet.reps) < ex.repHigh
      ? "Du hast noch Luft. Probiere eine weitere kontrollierte Wiederholung."
      : ex.weighted && w > 0 && next <= w * 1.1
        ? `Wenn die Technik stabil bleibt, ist die nächste Stufe ${fmtGewicht(next)} kg.`
        : technikTipp(ex) || "Halte den Bewegungsablauf kontrolliert.";
    return { text, tone: "ok", kind: "rir" };
  }

  // ⑤ Progressions-Hinweis aus der Verordnung.
  switch (presc.reason) {
    case "up":
      return {
        text: presc.w ? `Plan sagt ${presc.w} kg — du bist bereit.` : "Heute eine Stufe höher — du bist bereit.",
        tone: "push",
        kind: "presc",
      };
    case "down":
      return { text: "Etwas zurück, dafür sauber — so wächst es weiter.", tone: "ok", kind: "presc" };
    case "hold":
      return { text: "Gleiches Gewicht, bessere Wiederholungen.", tone: "ok", kind: "presc" };
    case "start":
      return {
        text: presc.suggestedWeight
          ? `Schätzung für den Start · ${fmtGewicht(presc.suggestedWeight)} kg. Teste erst leicht und lass zwei bis drei Wiederholungen in Reserve.`
          : "Startgewicht finden — zwei bis drei im Tank lassen.",
        tone: "ok",
        kind: "presc",
      };
    case "rep":
      return { text: "Eine Wiederholung mehr als letztes Mal — hol sie.", tone: "push", kind: "presc" };
    default:
      return null;
  }
}

/* ─────────────── Motivations-Zeile (Coach-Ansporn, an/aus) ─────────────── */

// Ton „spotter“: der Kumpel an der Bank — kurz, direkt, ermutigend, Technik
// vor Gewicht. Claim „Eine geht noch.“ (lib/marke.ts) taucht hier nur mit
// der Technik-Bedingung auf.
const MOTIVATE_START = [
  "Erster Satz. Locker rein.",
  "Los geht’s. Erst die Technik, dann das Gewicht.",
  "Ruhig anfangen. Der Rest kommt.",
  "Erster Satz. Spür rein, wie es heute geht.",
  "Sauber starten, Tempo im Griff.",
];
const MOTIVATE_MID = [
  "Gleiche Bahn, gleiche Spannung.",
  "Eine geht noch, wenn die Technik hält.",
  "Läuft. Dranbleiben.",
  "Genau so. Nächster Satz, gleiche Qualität.",
  "Atmen, sammeln, weiter.",
];
const MOTIVATE_LAST = [
  "Letzter Satz. Jetzt zählt’s.",
  "Letzter Satz. Alles rein, sauber bleiben.",
  "Einer noch. Den holst du dir.",
  "Letzter Satz. Mach ihn zum besten.",
];
const MOTIVATE_DONE = [
  "Sitzt. Weiter.",
  "Übung erledigt. Gut gemacht.",
  "Abgehakt. Nächste Übung.",
  "Das war sauber. Weiter geht’s.",
];

/**
 * Kurze, anspornende Coach-Zeile fürs Training — bewusst SEPARAT von `liveLine`
 * (die taktisch first-match-wins ist und deren `presc`-Zweig fast immer greift).
 * Deterministisch (daySeed + Satz-Stand), kontextbewusst nach Fortschritt: liefert
 * immer eine Zeile für Kraft-Übungen, `null` nur für Cardio. Rendert leise als
 * eigene Zeile (MotivationLine), per `settings.coachMotivation` abschaltbar.
 */
export function motivationLine(opts: {
  ex: Exercise;
  sets: SetEntry[];
  seed?: number;
}): LiveLine | null {
  const { ex } = opts;
  if (ex.pattern === "cardio") return null;
  const seed = opts.seed ?? daySeed(new Date());
  const done = (opts.sets ?? []).filter((s) => !s.warmup && isFilled(s)).length;
  const target = typeof ex.sets === "number" && ex.sets > 0 ? ex.sets : 3;
  const pool =
    done <= 0
      ? MOTIVATE_START
      : done >= target
        ? MOTIVATE_DONE
        : done >= target - 1
          ? MOTIVATE_LAST
          : MOTIVATE_MID;
  return { text: pick(pool, seed + done), tone: "push", kind: "motivate" };
}

/* ─────────────── Wochen-Mission: Persistenz + Review ─────────────── */

export interface MissionReview {
  kw: number;
  weekKey: string;
  sessions: number;
  sessionsTarget: number;
  sets: number;
  setsTarget: number;
  prs: number;
  /** Fokus-Muskel hat sein Wochenziel in JENER Woche erreicht (oder es gab keinen). */
  focusHit: boolean;
  outcomePct: number; // 0..1
}

/** Die im Storage eingefrorene Wochen-Mission — Montag generiert, Ziele
 *  driften nicht mit, wenn die Historie sich unter der Woche ändert. */
export interface StoredMission {
  version: 1;
  targets: MissionTargets;
  generatedAt: string;
  /** Ergebnis der VORWOCHE — füttert den ATLAS-Rapport. */
  lastReview?: MissionReview;
}

/** Bewertet eine (abgelaufene) Mission gegen das Log ihrer Zielwoche. */
export function reviewMission(
  targets: MissionTargets,
  log: LoggedSession[],
  allLib: Exercise[],
): MissionReview {
  const ref = new Date(`${targets.weekKey}T12:00:00`);
  const sessions = krafttageDerWoche(log, ref);
  const sets = weeklySetCount(log, ref);
  const prs = weeklyPrs(log, ref).length;
  const focusSets = targets.focusMuscle
    ? (weeklyMuscleVolume(log, allLib, ref).find((m) => m.muscle === targets.focusMuscle)
        ?.sets ?? 0)
    : 0;
  const focusHit =
    !targets.focusMuscle || focusSets >= (targets.focusTarget ?? VOLUME_TARGET.min);

  const parts = [
    Math.min(1, sessions / targets.sessionsTarget),
    Math.min(1, targets.setsTarget > 0 ? sets / targets.setsTarget : 0),
  ];
  if (targets.focusMuscle && targets.focusTarget) {
    parts.push(Math.min(1, focusSets / targets.focusTarget));
  }
  if (targets.prExId) parts.push(Number(weeklyPrs(log, ref).some(p => p.exId === targets.prExId)));

  return {
    kw: targets.kw,
    weekKey: targets.weekKey,
    sessions,
    sessionsTarget: targets.sessionsTarget,
    sets,
    setsTarget: targets.setsTarget,
    prs,
    focusHit,
    outcomePct: parts.reduce((a, b) => a + b, 0) / parts.length,
  };
}

/** Eine Zeile fürs Facts-Paket des Rapports (und den deterministischen Fallback). */
export function missionReviewFact(r: MissionReview): string {
  return (
    `Mission KW ${r.kw}: ${r.sessions}/${r.sessionsTarget} Krafttage, ` +
    `${r.sets}/${r.setsTarget} Sätze (${fmtPct(r.outcomePct)}), ` +
    `Fokus ${r.focusHit ? "erfüllt" : "offen"}, ` +
    `${r.prs} ${r.prs === 1 ? "Rekord" : "Rekorde"}.`
  );
}

/* ─────────────── Kontextblock (Chat/Rapport, PR BD) ─────────────── */

export function trainerContextBlock(t: TrainerState): string {
  const meters = t.mission.meters
    .map((m) => `${m.label} ${m.current}/${m.target}`)
    .join(" · ");
  const watch = t.watch.map((w) => `${w.label} ${w.value}`).join(" · ");
  return [
    `Direktive heute: "${t.directive.text}" (${t.directive.reason})`,
    `${t.mission.headline}: ${meters} (${fmtPct(t.mission.pct)}).`,
    `Wache: ${watch}.`,
  ].join("\n");
}
