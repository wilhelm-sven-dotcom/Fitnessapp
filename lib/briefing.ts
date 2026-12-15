import { buildCoachContext, lageBlock } from "@/lib/coach-context";
import { isoWeek } from "@/lib/format";
import { missionReviewFact, type MissionReview } from "@/lib/trainer";
import { fatigueState, type FatigueState } from "@/lib/fatigue";
import { phaseState, type PhaseState } from "@/lib/periodization";
import { weeklyPrs, type PrEvent } from "@/lib/records";
import { sessionVolume } from "@/lib/stats";
import { wochenziel } from "@/lib/wochenziel";
import type { Plateau } from "@/lib/plateau";
import {
  coverageCount,
  MUSCLE_LABEL,
  underservedMuscles,
  weeklyMuscleVolume,
} from "@/lib/volume";
import { TAG_MS, weekStartMon } from "@/lib/zeit";
import type { BodyMetric, CardioSession, Exercise, LoggedSession, Muscle } from "@/lib/types";

/**
 * Weekly briefing — "deine Woche als Magazin-Ausgabe". Synthesizes the week from
 * the whole engine (volume, balance, PRs, fatigue, phase) into structured facts.
 * `facts` feeds the AI editorial column; `coachNote` is the deterministic
 * fallback so the briefing is fully useful without an API round-trip.
 */
export interface Briefing {
  kw: number;
  weekCount: number;
  weekTarget: number;
  volT: number;
  volDeltaT: number;
  coverage: { hit: number; total: number };
  prs: PrEvent[];
  fatigue: FatigueState;
  phase: PhaseState;
  under: string[];
  facts: string;
  coachNote: string;
}

export function buildBriefing(opts: {
  log: LoggedSession[];
  cardio: CardioSession[];
  body: BodyMetric[];
  allLib: Exercise[];
  settings: { lastDeloadDate?: string };
  phase?: PhaseState;
  geschont?: readonly Muscle[];
  plateaus?: readonly Plateau[];
  /** Übungs-Id → Hilfsmittel-Notiz (z. B. „Unterstützungsband"). */
  exerciseNotes?: Record<string, string>;
  /** Review der Vorwochen-Mission (ATLAS) — fließt in Facts + Fallback-Note. */
  missionReview?: MissionReview;
  ref?: Date;
}): Briefing {
  const { log, cardio, body, allLib, settings } = opts;
  const ref = opts.ref ?? new Date();

  const monThis = weekStartMon(ref);
  const monLast = new Date(monThis);
  monLast.setDate(monThis.getDate() - 7);
  const sumVol = (from: Date, to: Date) =>
    log
      .filter((s) => {
        const t = new Date(s.date);
        return t >= from && t < to;
      })
      .reduce((a, s) => a + sessionVolume(s), 0);
  const far = new Date(ref.getTime() + 7 * TAG_MS);
  const volThisKg = sumVol(monThis, far);
  const volLastKg = sumVol(monLast, monThis);
  const volT = Math.round(volThisKg / 100) / 10;
  const volDeltaT = Math.round((volThisKg - volLastKg) / 100) / 10;
  const { anzahl: weekCount, ziel: weekTarget } = wochenziel(log, ref);

  const vols = weeklyMuscleVolume(log, allLib, ref);
  const coverage = coverageCount(vols);
  const under = underservedMuscles(vols).filter(v => !opts.geschont?.includes(v.muscle)).map((v) => MUSCLE_LABEL[v.muscle]);

  const prs = weeklyPrs(log, ref);
  const fatigue = fatigueState(log, cardio, ref);
  const phase = opts.phase ?? phaseState(settings, log, ref);

  // Deterministic coach note (fallback / always present).
  const prPart = prs.length
    ? `${prs.length} ${prs.length === 1 ? "neuer Rekord" : "neue Rekorde"} diese Woche — stark. `
    : "";
  const volPart = `${weekCount}/${weekTarget} Krafttage, ${String(volT).replace(".", ",")} t bewegt${
    volDeltaT ? ` (${volDeltaT > 0 ? "+" : ""}${String(volDeltaT).replace(".", ",")} t ggü. Vorwoche)` : ""
  }. `;
  const loadPart = fatigue.enough ? `${fatigue.title}. ` : "";
  const ruhig = phase.due || phase.returning || phase.phase === "entlastung";
  const nextPart = `${phase.due ? phase.reason + " " : ""}${phase.focus}${
    !ruhig && weekCount < weekTarget && under.length ? ` Berücksichtige beim nächsten Mal ${under.slice(0, 2).join(" und ")}.` : ""
  }`;
  const missionPart = opts.missionReview
    ? `Mission zu ${Math.round(opts.missionReview.outcomePct * 100)} % erfüllt. `
    : "";
  const coachNote = (missionPart + prPart + volPart + loadPart + nextPart).trim();

  // Compact facts for the AI editorial prompt.
  const facts = [
    buildCoachContext({ log, allLib, body, cardio, phase, exerciseNotes: opts.exerciseNotes, ref, geschont: opts.geschont, plateaus: opts.plateaus }),
    "",
    `Diese Woche: ${weekCount}/${weekTarget} Krafttage, ${String(volT).replace(".", ",")} t (${
      volDeltaT >= 0 ? "+" : ""
    }${String(volDeltaT).replace(".", ",")} t ggü. Vorwoche), Abdeckung ${coverage.hit}/${coverage.total}.`,
    prs.length
      ? `Neue Rekorde: ${prs.map((p) => `${p.name} ${p.value}`).join(", ")}.`
      : "Keine neuen Rekorde diese Woche.",
    fatigue.enough ? `Belastungs-Index: ${fatigue.title} (Akut/Schnitt ${fatigue.ratio.toFixed(2)}).` : "",
    lageBlock({ phase }),
    opts.missionReview ? missionReviewFact(opts.missionReview) : "",
  ]
    .filter(Boolean)
    .join("\n");

  return { kw: isoWeek(ref), weekCount, weekTarget, volT, volDeltaT, coverage, prs, fatigue, phase, under, facts, coachNote };
}
