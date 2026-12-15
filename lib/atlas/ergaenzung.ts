import { prescForItem, type ActiveSessionState, type PrescCtx } from "@/lib/active-session";
import { kurzhantelAnzahl } from "@/lib/equipment";
import { schontMuskeln } from "@/lib/erholung";
import { fmtGewicht, fmtSatz } from "@/lib/format";
import { passtZurSchonung } from "@/lib/progression";
import { MAX_ARBEITSSAETZE } from "@/lib/session-model";
import { workSets } from "@/lib/stats";
import { technikTipp } from "@/lib/technik";
import type { Exercise, Muscle, SetEntry } from "@/lib/types";
import { muscleOf, MUSCLE_LABEL } from "@/lib/volume";

const gueltig = (s: SetEntry) => Number.isFinite(Number(s.reps)) && Number(s.reps) > 0;
const amLimit = (s: SetEntry) => s.rir === 0 || s.intensity === 5;
export const satzText = (n: number) => (n === 1 ? "1 Satz" : n + " Sätze");

/** Lokale Einschätzung vor der Bestätigung. Sie verändert weder den Plan noch
 * die Vorbelegung. Satzanzahlen sind vorsichtige Richtwerte für Extras. */
export function ergaenzung(
  stand: ActiveSessionState,
  ex: Exercise,
  allLib: readonly Exercise[],
  ctx: PrescCtx,
  geschont: readonly Muscle[] = [],
  erholung = false,
) {
  const cardio = ex.pattern === "cardio" || ex.unit === "Min";
  const erlaubt =
    schontMuskeln(ex, geschont) &&
    passtZurSchonung(ex, {
      backSafe: stand.backSafe,
      injuries: ctx.profile?.injuries,
    });
  if (!erlaubt)
    return {
      cardio,
      anzahl: 1,
      erlaubt,
      grund: "Diese Übung belastet einen Bereich, den du heute schonst.",
      tipp: "Wähle eine andere Bewegung.",
    };

  const muskel = muscleOf(ex).primary;
  const byId = new Map(allLib.map((e) => [e.id, e]));
  let direkt = 0,
    indirekt = 0,
    minuten = 0,
    amAnschlag = false;
  for (const it of stand.session.items) {
    const basis = byId.get(it.exerciseId);
    if (!basis) continue;
    const fertig = workSets(stand.entries[it.id] ?? []).filter(gueltig);
    if (basis.pattern === "cardio" || basis.unit === "Min") {
      minuten += fertig.reduce((sum, s) => sum + Number(s.reps), 0);
      continue;
    }
    const { primary, secondary } = muscleOf(basis);
    if (primary === muskel) direkt += fertig.length;
    else if (secondary === muskel) indirekt += fertig.length;
    else continue;
    if (fertig.some(amLimit)) amAnschlag = true;
  }

  if (cardio)
    return {
      cardio,
      anzahl: 1,
      erlaubt,
      grund:
        (minuten
          ? "Du hast bereits " +
            minuten +
            (minuten === 1 ? " Minute" : " Minuten") +
            " absolviert. "
          : "") + "Plane einen lockeren Abschluss ein. Die Dauer kannst du am Gerät anpassen.",
      tipp: ex.cue,
    };

  const lp = ctx.lastPerf(ex.id);
  const letzte = workSets(lp?.sets ?? []).filter(gueltig);
  const start = letzte[0];
  const leicht =
    erholung ||
    stand.backSafe ||
    stand.session.variant === "reset" ||
    !!ctx.pause ||
    ctx.scale.cap ||
    ctx.scale.loadMult < 1;
  // Mitbelastung zählt wie im Wochenvolumen halb. Warm-ups, Platzhalter,
  // Zeitgeräte und entfernte Planpositionen erhöhen den Wert nicht.
  const last = direkt + indirekt / 2;
  const vorsicht = letzte.some(amLimit);
  const limit =
    amAnschlag || last >= 5 || (leicht && last >= 2)
      ? 1
      : !start || leicht || vorsicht || last >= 2
        ? 2
        : 3;
  const anzahl = Math.max(1, Math.min(MAX_ARBEITSSAETZE, limit, Math.round(ex.sets) || 1));
  const bisher = !last
    ? "noch kein Arbeitssatz"
    : [direkt && satzText(direkt) + " direkt", indirekt && satzText(indirekt) + " indirekt"]
        .filter(Boolean)
        .join(", ");
  const warum = amAnschlag
    ? "Du warst schon am Limit."
    : leicht
      ? "Heute ist ein ruhiger Einstieg sinnvoll."
      : last >= 2
        ? "Berücksichtige die Vorbelastung."
        : vorsicht
          ? "Zuletzt war ein Satz am Limit."
          : !start
            ? "Teste die Bewegung zuerst mit wenig Belastung."
            : "Trainiere mit etwas Reserve.";
  const grund = MUSCLE_LABEL[muskel] + " · " + bisher + ". " + warum;
  let tipp = technikTipp(ex) || ex.steps?.[0] || ex.cue;
  if (start) {
    const zuletzt = fmtSatz(ex.weighted ? start.weight : "", start.reps, ex.unit === "Sek");
    const vorschlag = prescForItem({ ...ex, sets: anzahl }, ctx, lp);
    const pro = kurzhantelAnzahl(ex) === 2 ? " pro Hantel" : "";
    const heute =
      limit === 1 || vorsicht || ((leicht || last >= 2) && vorschlag.reason === "up")
        ? "Passe das Gewicht bei Bedarf nach unten an."
        : vorschlag.w
          ? "Vorschlag " + fmtGewicht(vorschlag.w) + " kg" + pro + "."
          : "Lass etwas Reserve.";
    tipp =
      "Zuletzt im ersten Satz " +
      zuletzt +
      ". " +
      (ex.weighted ? heute : "Beende den Satz mit Reserve.");
  }
  return { cardio, anzahl, erlaubt, grund, tipp };
}
