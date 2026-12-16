import { fmtGewicht } from "@/lib/format";
import type { SetEntry } from "@/lib/types";

export interface EingabeHinweis {
  feld: "weight" | "reps";
  text: string;
  ungueltig?: boolean;
}

interface Bezug {
  vorher: SetEntry;
  vergleich?: SetEntry[];
  zeit?: boolean;
  hantel?: boolean;
  korrektur?: boolean;
  bestaetigt?: string;
}

/** Verdächtige Sprünge sind Rückfragen, keine Trainingsgrenzen. Nur
 * tatsächliche Arbeitssätze derselben Übung sind Vergleichsdaten. */
export function eingabeHinweis(
  neu: Pick<SetEntry, "weight" | "reps">,
  { vorher, vergleich, zeit, hantel, korrektur, bestaetigt }: Bezug,
): EingabeHinweis | undefined {
  const kg = Number(neu.weight);
  const n = Number(neu.reps);
  const menge = zeit ? "Sekunden" : "Wiederholungen";
  if (!zeit && neu.weight && (!/^\d+(?:\.\d{1,2})?$/.test(neu.weight) ||
      !Number.isSafeInteger(Math.round(kg * 100))))
    return { feld: "weight", ungueltig: true, text: "Gib ein nicht negatives Gewicht mit höchstens zwei Nachkommastellen ein." };
  if (neu.reps && (!/^\d+$/.test(neu.reps) || !Number.isSafeInteger(n) || n < 1))
    return { feld: "reps", ungueltig: true, text: `Gib für ${menge} eine ganze Zahl ab 1 ein.` };

  const letzte = vergleich?.filter(s => !s.warmup && Number(s.reps) > 0) ?? [];
  const basis = (feld: "weight" | "reps") => {
    const werte = letzte.map(s => Number(s[feld])).filter(x => x > 0 && Number.isFinite(x)).sort((a, b) => a - b);
    return werte[Math.floor(werte.length / 2)] || Number(vorher[feld]) || 0;
  };
  const alt = basis("weight");
  const letzteMenge = basis("reps");
  // Ein frisch geschätztes Startgewicht ist ungenauer als der Verlauf.
  const sprung = (letzte.length || korrektur) ? 2.5 : 5;
  const abweichung = (alt > 0 && kg >= alt * sprung && kg - alt >= (letzte.length || korrektur ? 20 : 50)) ||
    (letzte.length > 0 && !vorher.warmup && alt >= 20 && kg <= alt / 10);
  const lastAuffaellig = !zeit && kg > 0 && neu.weight !== bestaetigt &&
    (!korrektur || kg !== Number(vorher.weight)) && (kg >= (hantel ? 100 : 400) || abweichung);
  const mengeAuffaellig = n !== Number(vorher.reps) && (zeit
    ? n >= 600 || (letzteMenge > 0 && n >= 180 && n >= letzteMenge * 8)
    : n >= 100 || (letzteMenge > 0 && n >= 50 && n >= letzteMenge * 5));
  if (!lastAuffaellig && !mengeAuffaellig) return;
  const teile = [];
  if (lastAuffaellig) {
    const wert = fmtGewicht(kg) + " kg" + (hantel ? " je Hantel" : "");
    teile.push(abweichung
      ? `${wert} weichen deutlich von ${fmtGewicht(alt)} kg ab.`
      : `${wert} sind ungewöhnlich viel.`);
  }
  if (mengeAuffaellig) teile.push(`${n} ${menge} sind ungewöhnlich viel.`);
  return { feld: lastAuffaellig ? "weight" : "reps", text: teile.join(" ") };
}
