import { BEINE, schontMuskeln } from "@/lib/erholung";
import type { DailySession } from "@/lib/session-model";
import type { Exercise, Muscle } from "@/lib/types";
import { muscleOf, MUSCLE_LABEL } from "@/lib/volume";

export function trainingsbereich(muskeln: ReadonlySet<Muscle>) {
  const beine = [...muskeln].some(m => BEINE.includes(m));
  const oben = [...muskeln].some(m => m !== "core" && !BEINE.includes(m));
  return beine && oben ? "Ganzkörper" : oben ? "Oberkörper" : beine ? "Unterkörper" : "Rumpf";
}

/** Einschließlich Hilfsmuskeln und der Beinbelastung beim Ausdauertraining. */
export function geschonteMuskeln(ex: Exercise, geschont: readonly Muscle[]) {
  return geschont.filter(m => !schontMuskeln(ex, [m]));
}

/** Filter für bestehende und selbst bearbeitete Pläne vor dem Start.
 * Gespeicherte Einheiten sowie das Original bleiben unverändert. */
export function schoneMuskeln(
  s: DailySession,
  allLib: readonly Exercise[],
  geschont: readonly Muscle[],
): DailySession {
  if (!geschont.length || s.completedAt) return s;
  const byId = new Map(allLib.map(e => [e.id, e]));
  const muskeln = new Set<Muscle>();
  const items = s.items.filter(it => {
    const ex = byId.get(it.exerciseId);
    if (!ex) return true;
    // Nach einer manuellen Wahl nur die ausdrücklich bestätigten Muskeln
    // zulassen. Eine später neu eingestellte Schonung bleibt wirksam.
    const ausnahme = it.trotzSchonung;
    if (!schontMuskeln(ex, geschont) && (!s.edited || ausnahme?.id !== ex.id ||
        !Array.isArray(ausnahme.muskeln) ||
        !geschonteMuskeln(ex, geschont).every(m => ausnahme.muskeln.includes(m)))) return false;
    if (ex.pattern !== "cardio") muskeln.add(muscleOf(ex).primary);
    return true;
  });
  if (items.length === s.items.length) return s;
  const focus = [...muskeln].slice(0, 2).map(m => MUSCLE_LABEL[m]).join(" & ") || "Training";
  return {
    ...s,
    geschont: [...geschont],
    items,
    name: muskeln.size ? trainingsbereich(muskeln) + " · " + focus : focus,
    focus,
    briefing: "ATLAS spart die geschonten Muskeln bei seinen Vorschlägen aus.",
    supersatz: s.supersatz?.every(id => items.some(it => it.id === id)) ? s.supersatz : undefined,
  };
}
