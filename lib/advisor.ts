import { cardioAdvice } from "@/lib/cardio-advice";
import { ENTLASTUNG_PROZENT, type PhaseState } from "@/lib/periodization";
import { erkennePlateaus, type Plateau, type PlateauOptionen } from "@/lib/plateau";
import { wochenziel } from "@/lib/wochenziel";
import { VOLUME_LANDMARKS } from "@/lib/training-science";
import { MUSCLE_LABEL, type MuscleVolume } from "@/lib/volume";
import { TAG_MS } from "@/lib/zeit";
import type {
  AppSettings,
  BodyMetric,
  CardioSession,
  Exercise,
  LoggedSession,
  Muscle,
} from "@/lib/types";

export type CoachKind =
  | "deload"
  | "plateau"
  | "volume-over"
  | "volume-under"
  | "back-doctor"
  | "back-reset"
  | "cardio"
  | "recomp"
  | "volume-bump"
  | "exam";
export type CoachSeverity = "info" | "warn" | "urgent";

export interface CoachCard {
  kind: CoachKind;
  severity: CoachSeverity;
  title: string;
  body: string;
  exId?: string;
  action?: "deload" | "exam" | "back-reset";
}

function weeksSince(dateIso?: string): number {
  if (!dateIso) return Infinity;
  return (Date.now() - new Date(dateIso).getTime()) / (7 * TAG_MS);
}

/** Nur ein Angebot. Die Gewichte ändern sich erst nach Bestätigung. */
export function deloadSignal(phase: PhaseState): CoachCard | null {
  if (!phase.due) return null;
  return {
    kind: "deload",
    severity: "info",
    title: "Eine leichtere Woche ausprobieren?",
    body: `${phase.reason} Wenn du startest, schlägt die App etwa ${ENTLASTUNG_PROZENT} % der üblichen Last und möglichst einen Satz weniger pro Übung vor.`,
    action: "deload",
  };
}

/**
 * „Die Prüfung" — alle ~12 Wochen einen geführten Maximalkraft-Testtag
 * vorschlagen. Erst mit echter Historie sinnvoll; nie direkt nach einem
 * Deload (ermüdungsfrei testen), nie öfter als im Zyklus.
 */
const EXAM_WEEKS = 12;
export function examSignal(
  log: LoggedSession[],
  settings: AppSettings,
): CoachCard | null {
  if (log.length < 12) return null;
  const since = weeksSince(settings.lastExamDate);
  const historyWeeks = weeksSince(log[0]?.date);
  const eff = isFinite(since) ? since : historyWeeks;
  if (eff < EXAM_WEEKS) return null;
  // Frisch aus dem Deload: eine Woche wieder aufbauen, dann testen.
  const sinceDeload = weeksSince(settings.lastDeloadDate);
  if (sinceDeload < 1) return null;
  return {
    kind: "exam",
    severity: "info",
    title: "Die Prüfung ist fällig",
    body: "Zwölf Wochen Arbeit — Zeit, deine Bestwerte zu messen. Ein geführter Testtag: Rampe zum schweren Satz je Kernübung. ATLAS speichert die Ergebnisse und setzt deine Prognosen neu.",
    action: "exam",
  };
}

function plateauKarten(plateaus: readonly Plateau[]): CoachCard[] {
  return plateaus.slice(0, 2).map((p) => ({
    kind: "plateau",
    severity: "info",
    exId: p.exId,
    title: p.name,
    body: `${p.grund} ${p.tipp}`,
  }));
}

export function plateauSignals(
  log: readonly LoggedSession[],
  allLib: readonly Exercise[],
  opts: PlateauOptionen = {},
): CoachCard[] {
  return plateauKarten(erkennePlateaus(log, allLib, opts));
}

/**
 * Body recomposition read from the weight + waist trend (Optik/Definition focus).
 * Needs ≥ 2 entries of each, spanning ≥ 2 weeks, so it reflects a real trend.
 */
export function recompSignal(body: BodyMetric[]): CoachCard | null {
  const wts = body.filter((b) => b.weightKg != null);
  const wsts = body.filter((b) => b.waistCm != null);
  if (wts.length < 2 || wsts.length < 2) return null;
  const spanDays =
    (new Date(wts[wts.length - 1].date).getTime() - new Date(wts[0].date).getTime()) / TAG_MS;
  if (spanDays < 14) return null;
  const dW = (wts[wts.length - 1].weightKg as number) - (wts[0].weightKg as number);
  const dWaist = (wsts[wsts.length - 1].waistCm as number) - (wsts[0].waistCm as number);
  const f = (n: number) => `${n >= 0 ? "+" : ""}${Math.round(n * 10) / 10}`;
  if (dW >= 0.5 && dWaist <= -0.5)
    return {
      kind: "recomp",
      severity: "info",
      title: "Recomp läuft",
      body: `Gewicht ${f(dW)} kg, Bauch ${f(dWaist)} cm — du baust Muskeln auf und wirst schlanker. Genau die Richtung, weiter so.`,
    };
  if (dW >= 1 && dWaist >= 1)
    return {
      kind: "recomp",
      severity: "info",
      title: "Überschuss im Blick",
      body: `Gewicht ${f(dW)} kg, Bauch ${f(dWaist)} cm — der Zuwachs geht auch in die Taille. Etwas weniger Kalorienüberschuss hält den Aufbau definierter.`,
    };
  if (dW <= -0.5 && dWaist <= -0.5)
    return {
      kind: "recomp",
      severity: "info",
      title: "Du definierst",
      body: `Gewicht ${f(dW)} kg, Bauch ${f(dWaist)} cm — halt das Krafttraining schwer, damit die Muskeln beim Abnehmen geschützt bleiben.`,
    };
  return null;
}

const SEV_RANK: Record<CoachSeverity, number> = { urgent: 0, warn: 1, info: 2 };

export function coachCards(opts: {
  log: LoggedSession[];
  allLib: Exercise[];
  settings: AppSettings;
  seeDoctor: boolean;
  /** Letzte Einheit mit roter Rücken-Ampel (ein Signal, kein Arztfall). */
  lastBackRed?: boolean;
  muscleVolumes: MuscleVolume[];
  cardio: CardioSession[];
  body: BodyMetric[];
  phase: PhaseState;
  plateaus?: readonly Plateau[];
  geschont?: readonly Muscle[];
}): CoachCard[] {
  const cards: CoachCard[] = [];

  const rc = recompSignal(opts.body);
  if (rc) cards.push(rc);

  const ca = cardioAdvice(opts.cardio);
  if (ca.level !== "none")
    cards.push({
      kind: "cardio",
      severity: ca.level === "spare" ? "warn" : "info",
      title: ca.title,
      body: ca.body,
    });

  if (opts.seeDoctor)
    cards.push({
      kind: "back-doctor",
      severity: "urgent",
      title: "Rücken zweimal in Folge gereizt",
      body: "Nimm das ernst — sprich mit Arzt oder Physio, bevor du wieder schwer trainierst. Heute lieber nur Stabis und Mobilität.",
    });

  // EIN rotes Rücken-Signal (kein Arztfall) → der gewichtsfreie Reset ist
  // die direkte, startbare Antwort statt einer bloßen Warnung.
  if (!opts.seeDoctor && opts.lastBackRed)
    cards.push({
      kind: "back-reset",
      severity: "warn",
      title: "Rücken-Reset statt Eisen",
      body: "Letzte Einheit ‚rot': Heute gewichtsfrei — Stabilisatoren, Liegestütze, Körpergewicht. Der Rücken arbeitet mit, ohne Last zu tragen.",
      action: "back-reset",
    });

  const d = deloadSignal(opts.phase);
  if (d && !opts.seeDoctor && !opts.lastBackRed) cards.push(d);

  // Beim Wiedereinstieg und bei Entlastung keine Bestwerte oder Extrasätze fordern.
  if (d || opts.phase.phase === "entlastung" || opts.phase.returning || opts.seeDoctor || opts.lastBackRed)
    return cards.sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity]);

  const ex = examSignal(opts.log, opts.settings);
  if (ex) cards.push(ex);

  cards.push(...plateauKarten(opts.plateaus ?? erkennePlateaus(opts.log, opts.allLib, { phase: opts.phase })));

  opts.muscleVolumes
    .filter((v) => v.status === "over")
    .forEach((v) =>
      cards.push({
        kind: "volume-over",
        severity: "info",
        title: `${MUSCLE_LABEL[v.muscle]} über Ziel`,
        body: `${v.sets} Sätze diese Woche, über dem produktiven Maximum (~${VOLUME_LANDMARKS.mav}) — etwas zurücknehmen, damit die Erholung reicht.`,
      }),
    );

  // Mid/late-week volume gap: muscles still below the minimum effective volume
  // after real training this week. Gated so it never fires on an empty Monday,
  // and only when it's a focused gap (≤ 4 muscles), not a generally light week.
  const woche = wochenziel(opts.log);
  if (woche.anzahl >= 2 && woche.anzahl < woche.ziel) {
    const low = opts.muscleVolumes
      .filter((v) => v.status === "under" && !opts.geschont?.includes(v.muscle))
      .sort((a, b) => a.sets - b.sets);
    if (low.length >= 1 && low.length <= 4)
      cards.push({
        kind: "volume-under",
        severity: "info",
        title: "Nächster möglicher Schwerpunkt",
        body: `Berücksichtige beim nächsten Termin ${low.map((v) => MUSCLE_LABEL[v.muscle]).join(", ")}, wenn du gut erholt bist.`,
      });
  }

  return cards.sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity]);
}
