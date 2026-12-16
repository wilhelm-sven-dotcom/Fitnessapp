import type { AppSettings, ModellKey } from "@/lib/types";

export type Geraetewerte = NonNullable<AppSettings["geraetewerte"]>[string];

export const geraetefelder = [
  { id: "sitz", label: "Sitzhöhe", kurz: "Sitz", beispiel: "z. B. 4", max: 24 },
  { id: "lehne", label: "Rückenlehne", kurz: "Lehne", beispiel: "z. B. 2", max: 24 },
  { id: "griff", label: "Griffposition", kurz: "Griff", beispiel: "z. B. innen", max: 40 },
  { id: "radius", label: "Bewegungsradius", kurz: "Radius", beispiel: "z. B. B bis D", max: 40 },
  { id: "notiz", label: "Persönliche Notiz", kurz: "", beispiel: "Was möchtest du dir merken?", max: 140 },
] as const;

/** Dieselbe Kombimaschine kann für zwei Bewegungen anders eingestellt
 * sein. Eine Umbenennung des Studios ändert nichts am Schlüssel. */
export function geraeteschluessel(ortId: string, modell: ModellKey, uebungId: string) {
  return JSON.stringify([ortId, modell, uebungId]);
}

/** Auch für ältere oder importierte Daten nur beschriftete Textfelder zeigen. */
export function geraetewerte(raw: Geraetewerte | undefined): Geraetewerte | null {
  const clean: Geraetewerte = {};
  for (const { id, max } of geraetefelder) {
    const eingabe = raw?.[id];
    if (typeof eingabe !== "string") continue;
    const wert = eingabe.trim().slice(0, max);
    if (wert) clean[id] = wert;
  }
  return Object.keys(clean).length ? clean : null;
}
