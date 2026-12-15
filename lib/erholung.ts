import { hoursSince } from "@/lib/cardio";
import { sportLabel } from "@/lib/cardio-sport";
import type { CardioSession, Exercise, LoggedSession, Muscle, SetEntry } from "@/lib/types";
import { muscleOf, MUSCLE_ORDER } from "@/lib/volume";

/** Ohne Eintrag entscheidet die Schätzung. Die Wahl gilt nur für den heutigen Plan. */
export type ErholungsWahl = Partial<Record<Muscle, "schonen" | "bereit">>;

export interface MuskelStatus {
  muscle: Muscle;
  automatisch: boolean;
  schonen: boolean;
  grund: string;
}

export interface Erholung {
  muskeln: MuskelStatus[];
  schonen: Muscle[];
  /** Ausdrücklich freigegeben. Verletzungen und Rückenschonung gelten weiter. */
  bereit: Muscle[];
  wahl: ErholungsWahl;
}

export const BEINE: readonly Muscle[] = ["quads", "hamstrings", "glutes", "adductors", "calves"];
const BEIN_CARDIO = new Set(["bike", "c_lauf", "c_cross", "c_arc", "c_treppe", "c_rudern"]);

/** Auch den zweiten Zielmuskel berücksichtigen, z. B. Trizeps beim Bankdrücken.
 * Am Ruderergometer arbeiten die Beine trotz Hauptmuskel Rücken mit. */
export function schontMuskeln(ex: Exercise, schonen: readonly Muscle[] = []): boolean {
  if (!schonen.length) return true;
  if (ex.pattern === "cardio" && ex.req.some((k) => BEIN_CARDIO.has(k)) &&
      schonen.some((m) => BEINE.includes(m))) return false;
  const { primary, secondary } = muscleOf(ex);
  return !schonen.includes(primary) && (!secondary || !schonen.includes(secondary));
}

function anstrengung(satz: SetEntry, halten: boolean): number {
  if (halten) {
    if (satz.intensity === 4 || satz.intensity === 5) return 1.25;
    if (satz.intensity === 1 || satz.intensity === 2) return 0.5;
  } else {
    if (satz.rir === 0 || satz.rir === 1) return 1.25;
    if (satz.rir === 3 || satz.rir === 4) return 0.5;
  }
  return 1;
}

function zeit(stunden: number): string {
  return stunden < 1 ? "vor weniger als 1 Std." : `vor ${Math.floor(stunden)} Std.`;
}

/** Eine harte Einheit reicht. Bei doppelt importierten Fahrten zählt nur die
 * jüngste passende Aktivität. Für ältere Peloton-Einträge fehlt die Sportart. */
function beinAusdauer(cardio: readonly CardioSession[], ref: Date): string {
  let zuletzt = 24;
  let grund = "";
  for (const c of cardio) {
    if (c.intensity !== "hard" || !Number.isFinite(c.durationSec) || c.durationSec < 20 * 60) continue;
    const sport = c.sport ?? (c.source === "peloton" ? "ride" : undefined);
    if (sport !== "run" && sport !== "ride" && sport !== "interval") continue;
    const h = hoursSince(c.date, ref);
    if (!Number.isFinite(h) || h < 0 || h >= zuletzt) continue;
    zuletzt = h;
    grund = `${sportLabel(sport)} · ${Math.floor(c.durationSec / 60)} Min. intensiv · ${zeit(h)}`;
  }
  return grund;
}

/** Planungshilfe, keine Messung der tatsächlichen Erholung. Drei normal
 * anstrengende direkte Sätze sind die Schwelle. Mitbeanspruchung zählt wie
 * im Wochenvolumen halb. Nach 24 Stunden klingt der Einfluss bis 72 h ab. */
export function muskelErholung(
  log: readonly LoggedSession[],
  allLib: readonly Exercise[],
  cardio: readonly CardioSession[] = [],
  wahl: ErholungsWahl = {},
  ref = new Date(),
): Erholung {
  const byId = new Map(allLib.map((e) => [e.id, e]));
  const belastung = new Map(MUSCLE_ORDER.map((m) => [
    m, { summe: 0, direkt: 0, indirekt: 0, schwer: 0, zuletzt: Infinity },
  ]));
  for (const s of log) {
    const h = hoursSince(s.date, ref);
    if (!Number.isFinite(h) || h < 0 || h >= 72) continue;
    const anteil = Math.min(1, (72 - h) / 48);
    for (const eintrag of s.exercises ?? []) {
      const ex = byId.get(eintrag.id);
      if (!ex || ex.pattern === "cardio" || eintrag.unit === "Min") continue;
      let summe = 0, anzahl = 0, schwer = 0;
      for (const satz of eintrag.sets ?? []) {
        const n = Number(satz.reps);
        if (satz.warmup || !Number.isFinite(n) || n <= 0) continue;
        const faktor = anstrengung(satz, ex.unit === "Sek");
        anzahl++;
        if (faktor > 1) schwer++;
        summe += faktor;
      }
      if (!anzahl) continue;
      const { primary, secondary } = muscleOf(ex);
      const zaehle = (muscle: Muscle, direkt: boolean) => {
        const wert = belastung.get(muscle);
        if (!wert) return;
        wert.summe += summe * anteil * (direkt ? 1 : 0.5);
        if (direkt) wert.direkt += anzahl;
        else wert.indirekt += anzahl;
        wert.schwer += schwer;
        wert.zuletzt = Math.min(wert.zuletzt, h);
      };
      zaehle(primary, true);
      if (secondary && secondary !== primary) zaehle(secondary, false);
    }
  }

  const ausdauer = beinAusdauer(cardio, ref);
  const auswahl: ErholungsWahl = {};
  const muskeln = MUSCLE_ORDER.map((muscle): MuskelStatus => {
    const { summe, direkt, indirekt, schwer, zuletzt } = belastung.get(muscle)!;
    const sport = BEINE.includes(muscle) ? ausdauer : "";
    const automatisch = summe >= 3 || !!sport;
    const manuell = wahl?.[muscle];
    if (manuell === "bereit" || manuell === "schonen") auswahl[muscle] = manuell;
    const schonen = auswahl[muscle] ? auswahl[muscle] === "schonen" : automatisch;
    const anzahl = direkt + indirekt;
    const grund = [
      anzahl && `${anzahl} ${anzahl === 1 ? "Satz" : "Sätze"}`,
      indirekt && `${indirekt} indirekt`,
      schwer && `${schwer} schwer`,
      anzahl && `zuletzt ${zeit(zuletzt)}`,
      sport,
    ].filter(Boolean).join(" · ");
    return { muscle, automatisch, schonen, grund };
  });
  return {
    muskeln,
    schonen: muskeln.filter((m) => m.schonen).map((m) => m.muscle),
    bereit: MUSCLE_ORDER.filter((m) => auswahl[m] === "bereit"),
    wahl: auswahl,
  };
}
