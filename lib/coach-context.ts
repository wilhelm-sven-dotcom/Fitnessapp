import { cardioAdvice } from "@/lib/cardio-advice";
import type { FatigueState } from "@/lib/fatigue";
import { ENTLASTUNG_PROZENT, type PhaseState } from "@/lib/periodization";
import { hoursSince, lastRide, weeklyCardio } from "@/lib/cardio";
import { intensityLabel, kmLabel, sportLabel } from "@/lib/cardio-sport";
import { isFilled, oneRm, sessionVolume, workSets } from "@/lib/stats";
import { wochenziel } from "@/lib/wochenziel";
import type { Plateau } from "@/lib/plateau";
import { MUSCLE_LABEL, underservedMuscles, weeklyMuscleVolume } from "@/lib/volume";

import type {
  BodyMetric,
  CardioSession,
  Exercise,
  LoggedSession,
  Muscle,
  TrafficLight,
} from "@/lib/types";

const BACK_DE: Record<TrafficLight, string> = {
  green: "grün",
  yellow: "gelb",
  red: "rot",
};
const STATUS_DE = { under: "unter Ziel", in: "im Ziel", over: "über Ziel" } as const;

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", {
    day: "2-digit",
    month: "2-digit",
  });
}

/** Die tatsächlich geplante nächste Einheit — exakt das, was der Athlet beim
 *  Trainingsstart sieht (inkl. KI-Wochenplan, Zeitbudget, Readiness). */
export interface NextSessionInfo {
  name: string;
  focus?: string;
  estimatedMin?: number;
  /** Übungen in Trainingsreihenfolge; sets ≤ 0 = ohne Satzangabe (Cardio). */
  exercises: { name: string; sets: number }[];
}

function nextSessionLines(n: NextSessionInfo): string[] {
  return [
    "",
    `Nächste geplante Einheit: ${n.name}${n.focus ? ` (${n.focus})` : ""}${n.estimatedMin ? ` · ~${n.estimatedMin} Min` : ""}. Übungen in dieser Reihenfolge:`,
    n.exercises
      .map((e) => (e.sets > 0 ? `${e.name} (${e.sets} Sätze)` : e.name))
      .join(", "),
  ];
}

/**
 * Wo der Athlet im Trainingsblock steht und wie belastet er gerade ist — für
 * Plan und Chat. Vorher wusste ATLAS beim Planen weder von einer laufenden
 * Entlastungswoche (die App rechnet dann selbst die Gewichte herunter) noch
 * von einer hohen Belastung der letzten Tage.
 */
export function lageBlock(o: {
  phase?: PhaseState;
  deloadActive?: boolean;
  fatigue?: FatigueState;
}): string {
  const zeilen: string[] = [];
  if (o.phase)
    zeilen.push(
      `Trainingsblock: Wochenverlauf der Krafttage (letzte 7 Tage zuerst) ${o.phase.strengthDays.join(" / ")}. ${o.phase.title}. ${o.phase.reason}`,
    );
  if (o.deloadActive || o.phase?.phase === "entlastung")
    zeilen.push(
      `Entlastungswoche läuft. Die App senkt die Last auf etwa ${ENTLASTUNG_PROZENT} Prozent und kürzt die Sätze selbst. Nicht doppelt reduzieren. Keine Rekordversuche oder Zusatzsätze.`,
    );
  else if (o.phase?.due)
    zeilen.push("Eine Entlastungswoche ist optional und noch nicht gestartet. Keine Rekordversuche oder Zusatzsätze empfehlen.");
  else if (o.phase)
    zeilen.push("Keine Entlastungswoche vorschlagen. Bei Müdigkeit nur die heutige Einheit anpassen. Keine verpassten Sätze nachholen.", o.phase.focus);
  if (o.fatigue?.enough)
    zeilen.push(
      `Belastung der letzten 7 Tage: ${o.fatigue.band} (${o.fatigue.ratio.toFixed(2).replace(".", ",")}-fach des Wochenschnitts der letzten 4 Wochen).`,
    );
  return zeilen.length ? `Lage:\n${zeilen.join("\n")}` : "";
}

/**
 * Compact, token-limited training summary for the KI-Coach system prompt.
 * Pure — derived entirely from the user's own log/body. Kept short (last few
 * sessions, weekly volume, top lifts, weight trend) so the prompt stays cheap.
 */
export function buildCoachContext(opts: {
  log: LoggedSession[];
  allLib: Exercise[];
  body: BodyMetric[];
  cardio: CardioSession[];
  nextSession?: NextSessionInfo;
  phase?: PhaseState;
  ref?: Date;
  geschont?: readonly Muscle[];
  plateaus?: readonly Plateau[];
  /** Übungs-Id → Hilfsmittel-Notiz (z. B. „Unterstützungsband"). */
  exerciseNotes?: Record<string, string>;
}): string {
  const { log, allLib, body, cardio, nextSession, exerciseNotes } = opts;
  const woche = wochenziel(log, opts.ref);
  const lines: string[] = [
    `Diese Woche: ${woche.anzahl} von ${woche.ziel} Krafttagen. ${woche.grund}`,
    woche.ziel <= 2
      ? "Wenn möglich Ganzkörper mit Beinübung, Druck und Zug. Keine ausgefallenen Sätze nachholen."
      : woche.ziel >= 4
        ? `Heute bevorzugt ${woche.anzahl % 2 === 0 ? "Oberkörper" : "Unterkörper"}. Erholung und persönliche Schwerpunkte gehen vor.`
        : "Große Bewegungsmuster ausgewogen verteilen.",
  ];
  if (opts.geschont?.length) lines.push(
    `Heute schonen: ${opts.geschont.map(m => MUSCLE_LABEL[m]).join(", ")}. Auch bei Alternativen und Zubehör auslassen.`,
  );
  for (const p of (opts.plateaus ?? []).slice(0, 3)) {
    if (!opts.geschont?.includes(p.muskel)) lines.push(`Plateau ${p.name}. ${p.grund} ${p.tipp}`);
  }
  if (!log.length && !cardio.length) {
    return [
      ...lines,
      "Noch keine Einheiten protokolliert.",
      ...(nextSession?.exercises.length ? nextSessionLines(nextSession) : []),
    ].join("\n");
  }
  lines.push("", "Letzte Einheiten:");
  log.slice(-5).forEach((s) => {
    const back = s.backTraffic ? ` · Rücken ${BACK_DE[s.backTraffic]}` : "";
    const dl = s.isDeload ? " · Entlastung" : "";
    const rs = s.isBackReset ? " · Rücken-Reset (gewichtsfrei)" : "";
    lines.push(
      `- ${fmtDate(s.date)} ${s.dayName} (${s.focus})${back}${dl}${rs} · Volumen ${Math.round(sessionVolume(s))}`,
    );
  });

  const vols = weeklyMuscleVolume(log, allLib, opts.ref);
  lines.push(
    "",
    "Arbeitssätze je Muskel und individuelle Wochenorientierung:",
  );
  lines.push(
    vols
      .map((v) => `${MUSCLE_LABEL[v.muscle]} ${v.sets}/${v.ziel?.min} (${STATUS_DE[v.status]})`)
      .join(", "),
  );
  const under = underservedMuscles(vols).filter(v => !opts.geschont?.includes(v.muscle));
  if (under.length && woche.anzahl < woche.ziel && !(opts.phase?.due || opts.phase?.returning || opts.phase?.phase === "entlastung"))
    lines.push(
      `Unter Ziel, beim Planen bevorzugen: ${under.map((v) => MUSCLE_LABEL[v.muscle]).join(", ")}.`,
    );

  // Strongest estimated 1RMs across all history.
  const best: Record<string, { name: string; e1rm: number }> = {};
  log.forEach((s) =>
    (s.exercises ?? []).forEach((e) =>
      workSets(e.sets)
        .filter(isFilled)
        .forEach((st) => {
          const w = Number(st.weight) || 0;
          if (w <= 0) return;
          const e1 = oneRm(w, Number(st.reps) || 0);
          if (!best[e.id] || e1 > best[e.id].e1rm) best[e.id] = { name: e.name, e1rm: e1 };
        }),
    ),
  );
  const tops = Object.values(best)
    .sort((a, b) => b.e1rm - a.e1rm)
    .slice(0, 5);
  if (tops.length) {
    lines.push("", "Stärkste Schätz-1RM:");
    lines.push(tops.map((t) => `${t.name} ~${Math.round(t.e1rm)} kg`).join(", "));
  }

  // Vom Athleten hinterlegte Hilfsmittel je Übung — der Coach muss sie kennen
  // (z. B. „Unterstützungsband" = assistierte, leichtere Ausführung).
  if (exerciseNotes && Object.keys(exerciseNotes).length) {
    const nameById = new Map(allLib.map((e) => [e.id, e.name]));
    const notes = Object.entries(exerciseNotes)
      .filter(([, v]) => v && v.trim())
      .map(([id, v]) => `${nameById.get(id) ?? id}: ${v.trim()}`);
    if (notes.length) {
      lines.push(
        "",
        "Hilfsmittel je Übung (bei Empfehlungen und Lastvergleichen berücksichtigen):",
        notes.join("; "),
      );
    }
  }

  const bw = body.filter((b) => b.weightKg != null);
  if (bw.length) {
    const first = bw[0].weightKg as number;
    const last = bw[bw.length - 1].weightKg as number;
    const d = Math.round((last - first) * 10) / 10;
    lines.push("", `Körpergewicht: aktuell ${last} kg (${d >= 0 ? "+" : ""}${d} kg seit Start).`);
  }

  if (cardio.length) {
    const wk = weeklyCardio(cardio);
    lines.push("", "Ausdauer:");
    const wkDist = wk.distance ? ` · ${kmLabel(wk.distance)}` : "";
    const wkCal = wk.calories ? ` · ${wk.calories} kcal` : "";
    lines.push(
      `Diese Woche: ${wk.count} Einheiten · ${wk.minutes} Min${wkDist} · ${wk.kj} kJ${wkCal}.`,
    );
    const lr = lastRide(cardio);
    if (lr) {
      const h = Math.round(hoursSince(lr.date));
      const km = lr.distance ? ` · ${kmLabel(lr.distance)}` : "";
      const kj = lr.kj != null ? ` · ${lr.kj} kJ` : "";
      const cal = lr.calories ? ` · ${lr.calories} kcal` : "";
      lines.push(
        `Letzte Einheit: ${sportLabel(lr.sport)}, vor ${h} h · ${Math.round(lr.durationSec / 60)} Min${km}${kj}${cal} (${intensityLabel(lr.intensity)})${lr.title ? ` — ${lr.title}` : ""}.`,
      );
    }
  }

  const ca = cardioAdvice(cardio);
  if (ca.level !== "none")
    lines.push("", `Trainings-Hinweis (Cardio-Interferenz): ${ca.title}.`);

  if (nextSession?.exercises.length) lines.push(...nextSessionLines(nextSession));

  return lines.join("\n");
}
