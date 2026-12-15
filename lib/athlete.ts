import type {
  AppSettings,
  BodyMetric,
  Experience,
  InjuryArea,
  Muscle,
  TrainingGoal,
} from "@/lib/types";
import { MUSCLE_LABEL, MUSCLE_ORDER } from "@/lib/volume";

/**
 * A fully-resolved profile: the user's `athleteProfile` with sensible fallbacks.
 * Defaults are seeded from the values that used to be hardcoded ("Sven", 1,93 m,
 * ~90 kg, erfahren, Aufbau+Optik, Rücken) so behaviour is unchanged until edited.
 */
export interface EffectiveProfile {
  sex?: "m" | "w" | "divers";
  age?: number;
  heightCm: number;
  bodyweightKg: number;
  experience: Experience;
  goals: TrainingGoal[];
  fokusMuskeln?: Muscle[];
  injuries: InjuryArea[];
}

export const MAX_FOKUSMUSKELN = 2;

/** Auch aus importierten Profilen nur bekannte Gruppen in der gewählten Reihenfolge übernehmen. */
function fokusAuswahl(werte: unknown): Muscle[] {
  if (!Array.isArray(werte)) return [];
  const muskeln = werte.filter((m): m is Muscle => MUSCLE_ORDER.includes(m));
  return [...new Set(muskeln)].slice(0, MAX_FOKUSMUSKELN);
}

export function effectiveProfile(
  settings: AppSettings,
  body: BodyMetric[] = [],
): EffectiveProfile {
  const p = settings.athleteProfile ?? {};
  const latestBw = [...body].reverse().find((b) => b.weightKg != null)?.weightKg;
  return {
    sex: p.sex,
    age: p.age,
    heightCm: p.heightCm ?? 193,
    bodyweightKg: p.bodyweightKg ?? latestBw ?? 90,
    experience: p.experience ?? "fortgeschritten",
    goals: p.goals && p.goals.length ? p.goals : ["aufbau", "optik"],
    fokusMuskeln: fokusAuswahl(p.fokusMuskeln),
    injuries: p.injuries ?? ["rücken"],
  };
}

const EXP_LABEL: Record<Experience, string> = {
  anfänger: "Anfänger",
  fortgeschritten: "fortgeschritten",
  erfahren: "erfahren",
};
const GOAL_LABEL: Record<TrainingGoal, string> = {
  aufbau: "Muskelaufbau",
  optik: "Optik/Definition",
  kraft: "Kraft",
};
export const INJURY_LABEL: Record<InjuryArea, string> = {
  rücken: "unterer Rücken",
  knie: "Knie",
  schulter: "Schulter",
  ellbogen: "Ellbogen",
  handgelenk: "Handgelenk",
};

/** German persona sentence for the coach/builder system prompts — replaces the
 *  formerly hardcoded "Profil: Ziel Muskelaufbau, 1,93 m / ~90 kg, Rücken". */
export function athletePersona(p: EffectiveProfile, name?: string): string {
  const who: string[] = [];
  if (p.sex) who.push(p.sex === "m" ? "männlich" : p.sex === "w" ? "weiblich" : "divers");
  if (p.age) who.push(`${p.age} J`);
  who.push(`${p.heightCm} cm`);
  who.push(`${p.bodyweightKg} kg`);
  const goals = p.goals.map((g) => GOAL_LABEL[g]).join(" + ");
  const lead = name?.trim() ? `Profil von ${name.trim()} · ` : "Profil · ";
  const inj = p.injuries.length
    ? ` Nur schonend belasten · ${p.injuries.map((i) => INJURY_LABEL[i]).join(", ")}.`
    : "";
  const fokus = fokusAuswahl(p.fokusMuskeln).map((m) => MUSCLE_LABEL[m]);
  const wunsch = fokus.length
    ? ` Bevorzuge ${fokus.join(" und ")} bei ausreichender Erholung und passender Ausstattung.${inj ? " Schonung geht vor." : ""}`
    : "";
  return `${lead}${who.join(", ")} · Trainingserfahrung ${EXP_LABEL[p.experience]} · Ziel ${goals}.${inj}${wunsch}`;
}
