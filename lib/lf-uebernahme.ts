import { istGeraeteUebung, LIB } from "@/lib/exercises";
import { hasFuer, ORT_STUDIO_ID } from "@/lib/orte";
import { reqOk } from "@/lib/progression";
import { bewegungKey, gleicherOrt } from "@/lib/varianten";
import type { DailySession } from "@/lib/session-model";
import type { Exercise, GymProfile, LoggedSession, SessionExercise } from "@/lib/types";

/** Frühere Geräte und neue Modelle teilen nach Möglichkeit dieselbe
 * Übungs-ID. Für ähnliche Mechaniken nur den Verlauf verknüpfen, damit
 * unterschiedliche Lasten keine gemeinsamen Rekorde oder Ziele erzeugen. */
const vergleichbar = [
  ["row_machine", "cable_row"],
  ["calf_seated", "calf_extension"],
  ["leg_press", "linear_leg_press"],
  ["leg_curl", "seated_leg_curl", "kneeling_curl"],
  ["chest_press_machine", "dual_axis_press"],
  ["back_ext", "seated_back_extension"],
  ["lat_pulldown", "pulldown_machine"],
  ["cable_curl", "curl_machine"],
  ["lateral_machine", "cable_lateral"],
  ["pec_deck", "cable_fly"],
  ["pushdown", "extension_machine"],
];

export function modellZuordnung(ort: GymProfile, katalog = LIB): Map<string, Exercise> {
  const passt = hasFuer(ort);
  const zuordnung = new Map(katalog.filter((e) => reqOk(e, passt)).map((e) => [e.id, e]));
  for (const ids of vergleichbar) {
    const passend = ids.map((id) => zuordnung.get(id)).filter((e) => !!e);
    if (passend.length !== 1) continue;
    for (const id of ids) zuordnung.set(id, passend[0]);
  }
  return zuordnung;
}

export interface FruehereSaetze {
  date: string;
  von: SessionExercise;
  ziel?: Exercise;
}

/** Rein lesende Zuordnung beim Öffnen, auch nach erneutem Import oder Sync.
 * Ein alter Satz bleibt an genau einem Tag und wird immer nur einmal gezählt. */
export function studioVerlauf(log: LoggedSession[], ort: GymProfile) {
  const ziel = modellZuordnung(ort);
  const geraete = new Set(
    LIB.filter((e) => istGeraeteUebung(e) || e.pattern === "cardio").map((e) => e.id),
  );
  const gleich: FruehereSaetze[] = [];
  const uebernommen: FruehereSaetze[] = [];
  const ohne: FruehereSaetze[] = [];
  const hier = log.filter(
    (s) => gleicherOrt(s, ort.name, ort.id) || (!s.ortId && !s.ort && ort.id === ORT_STUDIO_ID),
  );
  for (const s of hier) {
    for (const von of s.exercises) {
      if (!geraete.has(von.id) || !von.sets.some((satz) => !satz.warmup && Number(satz.reps) > 0))
        continue;
      const ex = ziel.get(von.id);
      const liste = !ex ? ohne : ex.id === von.id ? gleich : uebernommen;
      liste.push({ date: s.date, von, ziel: ex });
    }
  }
  return { hier, gleich, uebernommen, ohne };
}

export function satzAnzahl(liste: FruehereSaetze[]) {
  return liste.reduce(
    (n, eintrag) => n + eintrag.von.sets.filter((s) => !s.warmup && Number(s.reps) > 0).length,
    0,
  );
}

/** Bereits bearbeitete Pläne behalten Reihenfolge und Satzanzahlen, sofern
 * die entsprechende Bewegung im Studio noch verfügbar ist. */
export function modellPlan(
  plan: DailySession,
  ort: GymProfile,
  disabled: string[] = [],
): DailySession {
  if (!ort.nurLifeFitness || plan.completedAt) return plan;
  const zuordnung = modellZuordnung(ort);
  const belegt = new Set<string>();
  const items = plan.items.flatMap((it) => {
    // Die explizite Ausnahme gilt nur an diesem Ort und für diese konkrete Übung.
    if (plan.edited && it.einmalig?.id === it.exerciseId && it.einmalig.ortId === ort.id &&
        (!plan.ort || plan.ort.id === ort.id) && !belegt.has(bewegungKey(it.exerciseId))) {
      belegt.add(bewegungKey(it.exerciseId));
      return [it];
    }
    const ex = zuordnung.get(it.exerciseId);
    if (
      !ex ||
      belegt.has(bewegungKey(ex.id)) ||
      disabled.includes(ex.id)
    )
      return [];
    belegt.add(bewegungKey(ex.id));
    if (ex.id === it.exerciseId) return [it];
    return [
      {
        id: it.id,
        sets: it.sets,
        exerciseId: ex.id,
        repLow: ex.repLow,
        repHigh: ex.repHigh,
        intro: ex.cue,
        why: "Passende Variante an deinem Life-Fitness-Gerät.",
      },
    ];
  });
  return items.length === plan.items.length && items.every((it, i) => it === plan.items[i])
    ? plan
    : { ...plan, items };
}

/** Beim Fortsetzen dürfen bereits eingetragene Lasten und Sätze nie still
 * auf andere Maschinen verschoben werden. Nur unverändert passende Pläne starten. */
export function passtZumStudio(plan: DailySession, studio: GymProfile, disabled: string[]) {
  return !plan.completedAt && (!plan.ort || plan.ort.id === studio.id) &&
    modellPlan(plan, studio, disabled) === plan;
}
