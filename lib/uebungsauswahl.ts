import { geraetText } from "@/lib/equipment";
import { istGeraeteUebung, PATTERN_LABEL } from "@/lib/exercises";
import { katalogNr, LIFE_FITNESS, modelleFuer, type Modell } from "@/lib/life-fitness";
import type { EquipKey, Exercise, ModellKey, Muscle } from "@/lib/types";
import { bewegungKey } from "@/lib/varianten";
import { muscleOf, MUSCLE_LABEL } from "@/lib/volume";

export const UEBUNGSTYP = {
  maschine: "Maschinen",
  kabel: "Kabelzug",
  hantel: "Hanteln",
  koerper: "Körpergewicht",
  zubehoer: "Zubehör",
  ausdauer: "Ausdauer & Mobilität",
} as const;
export type Uebungstyp = keyof typeof UEBUNGSTYP;

export function typVon(ex: Exercise): Uebungstyp {
  if (ex.pattern === "cardio") return "ausdauer";
  if (ex.req.includes("cable")) return "kabel";
  if (ex.req.some(k => ["bar", "db", "kb", "dumbbell", "kettlebell", "weight"].includes(k))) return "hantel";
  if (istGeraeteUebung(ex)) return "maschine";
  return ex.req.some(k => ["bands", "box", "rings"].includes(k)) ? "zubehoer" : "koerper";
}

const synonyme: Partial<Record<Muscle, string>> = {
  chest: "Brustmuskel Chest",
  back: "Latissimus Rückenmuskel Back",
  shoulders: "Schulter Deltoid",
  biceps: "Bizeps Biceps Arm",
  triceps: "Trizeps Triceps Arm",
  quads: "Beine Oberschenkel vorn Beinstrecker Quads",
  hamstrings: "Beine Oberschenkel hinten Beinbeuger Hamstrings",
  adductors: "Beine Oberschenkel innen",
  glutes: "Po Hüfte Gluteus",
  calves: "Beine Wade",
  core: "Bauch Rumpf Stabilität",
};
const begriffe = (m?: Muscle) => m ? `${MUSCLE_LABEL[m]} ${synonyme[m] ?? ""}` : "";
const norm = (text: string) => text.toLowerCase().replace(/ß/g, "ss").replace(/([aou])e/g, "$1")
  .normalize("NFD").replace(/[^a-z0-9]/g, "");

/** Begriffe dürfen sich auf Übung, Belastung und Modell verteilen, z. B.
 * „Brust LF1: 011“. Eine alleinstehende Nummer meint genau ein Modell. */
export function passtZurSuche(ex: Exercise, modell: Modell | undefined, suche: string): boolean {
  if (!suche.trim()) return true;
  const { primary, secondary } = muscleOf(ex);
  const nummer = modell && katalogNr(modell);
  const text = norm([
    ex.name, ex.tag, PATTERN_LABEL[ex.pattern], UEBUNGSTYP[typVon(ex)], geraetText(ex.req),
    begriffe(primary), begriffe(secondary), ex.custom && "Eigene Übung",
    modell && "Life Fitness LF1", modell?.gruppe, modell?.label, modell?.deutsch, modell?.code,
  ].filter(Boolean).join(" "));
  return suche.trim().replace(/\blf\s*1\s*[:#-]?\s*(?=\d{3}\b)/ig, "")
    .replace(/\blf\s*[:#-]?\s*(?=\d{3}\b)/ig, "").split(/\s+/).every(t => {
      const wort = norm(t);
      if (/^#?\d{1,3}$/.test(t)) return nummer === wort.padStart(3, "0");
      return text.includes(wort);
    });
}

const modellKeys = LIFE_FITNESS.map(m => m.key);
// Beim Tippen nur noch die passenden Modelle durchsuchen. Die Zuordnung
// zu allen LF-Geräten bleibt für dieselbe Übung gleich, die Ortswahl nicht.
const katalogModelle = new WeakMap<Exercise, Modell[]>();
function alleModelle(ex: Exercise) {
  const vorhanden = katalogModelle.get(ex);
  if (vorhanden) return vorhanden;
  const modelle = modelleFuer(ex, modellKeys);
  katalogModelle.set(ex, modelle);
  return modelle;
}

export interface KatalogWahl {
  ex: Exercise;
  gesperrt?: string;
  trotzSchonung?: Muscle[];
}
export interface AuswahlTreffer extends KatalogWahl {
  modell?: Modell;
  typ: Uebungstyp;
  muskel: Muscle;
  neben?: Muscle;
  aktuell: boolean;
  lokal: boolean;
}

/** Im Studio pro Übung eine Zeile. In „Alle“ ist jedes geeignete Modell
 * einzeln wählbar. Bei der Suche bleiben Nummer, Bild und Auswahl gekoppelt. */
export function auswahlTreffer(opts: {
  pool: readonly Exercise[];
  katalog?: readonly KatalogWahl[];
  equip: readonly EquipKey[];
  aktuell: string;
  aktuellesModell?: ModellKey;
  alle: boolean;
  suche: string;
  typ?: Uebungstyp;
  muskel?: Muscle;
}): AuswahlTreffer[] {
  const { pool, katalog, equip, aktuell, aktuellesModell, alle, suche, typ, muskel } = opts;
  const vorOrt = new Set(pool.map(ex => ex.id));
  const keys = new Set(equip);
  const daten: readonly KatalogWahl[] = alle && katalog ? katalog : pool.map(ex => ({ ex }));
  const ergebnis: AuswahlTreffer[] = [];
  for (const { ex, gesperrt, trotzSchonung } of daten) {
    if (!alle && ex.id === aktuell && !aktuellesModell && !suche.trim()) continue;
    const art = typVon(ex);
    const { primary, secondary } = muscleOf(ex);
    if ((typ && typ !== art) || (muskel && muskel !== primary && muskel !== secondary)) continue;
    const hier = modelleFuer(ex, equip);
    // Bei mehreren passenden Stationen ist ohne konkrete Auswahl keine
    // davon sicher die aktuelle. Alle bleiben über ihre Nummer wählbar.
    const aktuellKey = aktuellesModell ?? (hier.length === 1 ? hier[0].key : undefined);
    if (!alle && hier.length > 1 && hier[0].key === aktuellesModell) {
      hier.push(hier.shift()!);
    }
    const modelle = alle ? alleModelle(ex) : hier;
    // Eine zu Hause verfügbare Hantelübung etwa darf weiterhin ohne
    // bestimmte Markenbank gewählt werden.
    const ohneModell = !modelle.length || (alle && !hier.length && vorOrt.has(ex.id));
    for (const modell of ohneModell ? [undefined, ...modelle] : modelle) {
      if (!passtZurSuche(ex, modell, suche)) continue;
      const aktiv = ex.id === aktuell && aktuellKey === modell?.key;
      if (!alle && aktiv) continue;
      ergebnis.push({
        ex, modell, gesperrt, trotzSchonung, typ: art, muskel: primary, neben: secondary, aktuell: aktiv,
        lokal: vorOrt.has(ex.id) && (!modell || keys.has(modell.key)),
      });
      if (!alle) break;
    }
  }
  return ergebnis;
}

/** ATLAS schlägt nur auswählbare Übungen mit demselben Hauptmuskel vor.
 * Beispielsweise zählt bei einer Brustpresse Trizeps nur als Nebenmuskel. */
export function tauschAlternativen(
  treffer: AuswahlTreffer[],
  aktuell?: Exercise,
  aktuellesModell?: ModellKey,
): AuswahlTreffer[] {
  if (!aktuell || (aktuell.pattern === "cardio" && !aktuell.muscle)) return [];
  const { primary } = muscleOf(aktuell);
  const passende = treffer.filter(t => t.lokal && !t.gesperrt && !t.trotzSchonung && !t.aktuell &&
    (!aktuellesModell || t.modell?.key !== aktuellesModell) &&
    (aktuell.pattern === "cardio" ? t.typ === "ausdauer" && !!t.ex.muscle : t.typ !== "ausdauer") &&
    // Die Sammelgruppe Rücken enthält auch Rückenstrecker. Eine
    // Zugübung ersetzt keine gezielte Streckung im unteren Rücken.
    (primary !== "back" || (t.ex.pattern === "hinge") === (aktuell.pattern === "hinge")) &&
    t.muskel === primary && t.ex.id !== aktuell.id);
  const rang = (e: Exercise) => bewegungKey(e.id) === bewegungKey(aktuell.id) ? 0 :
    e.pattern === aktuell.pattern ? 1 : 2;
  passende.sort((a, b) => rang(a.ex) - rang(b.ex));
  return passende.filter((t, i) => passende.findIndex(a => a.ex.id === t.ex.id) === i).slice(0, 2);
}
