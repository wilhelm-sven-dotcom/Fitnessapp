import { ALLE_GERAETE, MASCHINEN_KEYS, STUDIO_EQUIP } from "@/lib/exercises";
import { istModell, ohneDoppelteGeraete, ortFunktionen } from "@/lib/life-fitness";
import { NUR_GERAETE, NUR_LIFE_FITNESS, STUDIO_HANTELN } from "@/lib/progression";
import type { AppSettings, EquipKey, GymProfile, LoggedSession, Pattern } from "@/lib/types";

/**
 * Trainingsorte („Zuhause“, „Studio“, frei benennbar). Im Code heißen sie
 * weiter `GymProfile`/`gyms` — die Oberfläche sagt „Ort“.
 *
 * Der aktive Ort ist DIE Wahrheit für die Geräte: `equip` wird daraus
 * abgeleitet, KEYS.equip ist nur noch ein Spiegel. Vorher liefen die flache
 * Liste (Merge: lokal gewinnt) und `activeGymId` (Merge: Cloud gewinnt)
 * auseinander, sobald zwei Geräte im Spiel waren.
 */

/** Feste Ids der vorbelegten Orte — auf jedem Gerät gleich, damit die
 *  Cloud-Union (Merge per id) keine Dubletten erzeugt. */
export const ORT_ZUHAUSE_ID = "gym_zuhause";
export const ORT_STUDIO_ID = "gym_studio";

/** Nur die persönliche Vorlage automatisch zur einzigen Trainingsoption
 * machen. Andere Orte und ihre Geräte bleiben für Verlauf und Rückkehr erhalten. */
export function nurStudioOrt(
  gyms: readonly GymProfile[],
  settings: Pick<AppSettings, "nurStudioId" | "studioHanteln">,
): GymProfile | undefined {
  const id = settings.nurStudioId;
  if (id === null) return undefined;
  const ort = gyms.find((g) => g.id === (id ?? ORT_STUDIO_ID));
  if (!ort?.nurLifeFitness) return undefined;
  // Ältere Exporte enthalten die Modellliste ohne das Vorlagen-Flag.
  if (id === undefined && !ort.studioLF1 &&
      !(ort.equip.length === STUDIO_EQUIP.length && STUDIO_EQUIP.every((k) => ort.equip.includes(k))))
    return undefined;
  return { ...ort, studioHanteln: settings.studioHanteln !== false };
}

const namensKey = (name: string) => name.trim().toLowerCase();
const fruehereNamen = (g: GymProfile) =>
  Array.isArray(g.fruehereNamen)
    ? g.fruehereNamen.filter((n): n is string => typeof n === "string" && !!n.trim())
    : [];

/** Beim Einrichten der Vorlage und beim manuellen Umbenennen dieselbe
 * Verbindung zu den alten Einträgen erhalten. */
export function mitOrtsnamen(ort: GymProfile, name: string): GymProfile {
  if (ort.name === name) return ort;
  const frueher = new Map(fruehereNamen(ort).map((n) => [namensKey(n), n]));
  frueher.set(namensKey(ort.name), ort.name);
  frueher.delete(namensKey(name));
  return { ...ort, name, fruehereNamen: [...frueher.values()] };
}

/** Nur beim Lesen alte Namen auflösen. Das Originalprotokoll bleibt erhalten,
 * eine vorhandene ID hat immer Vorrang. Neu angelegte Orte können einen
 * früheren Namen wiederverwenden, ihre neuen Sätze tragen bereits eine ID. */
export function mitOrtsbezug(log: LoggedSession[], gyms: GymProfile[]): LoggedSession[] {
  const ids = new Map<string, string | null>();
  for (const g of gyms) {
    for (const name of fruehereNamen(g)) {
      const key = namensKey(name);
      ids.set(key, ids.has(key) && ids.get(key) !== g.id ? null : g.id);
    }
  }
  if (!ids.size) return log;
  return log.map((s) => {
    if (s.ortId || typeof s.ort !== "string") return s;
    const ortId = ids.get(namensKey(s.ort));
    return ortId ? { ...s, ortId } : s;
  });
}

/** Früherer Auto-Name des ersten Profils — nie vom Nutzer gewählt. */
const ALT_NAME = "Mein Gym";

const GUELTIG = new Set<string>(ALLE_GERAETE.map((e) => e.key));

/** Nur bekannte Geräte-Keys, ohne Dubletten (Sync-/Import-Härtung). Der alte
 *  Sammelschalter `machine` wird zu allen Einzelgeräten — auch für Daten, die
 *  ein Gerät mit älterem Stand per Cloud-Sync schickt. */
export function cleanEquip(x: unknown, nurLifeFitness = false): EquipKey[] {
  if (!Array.isArray(x)) return [];
  const out: EquipKey[] = [];
  const add = (k: EquipKey) => {
    if (!out.includes(k)) out.push(k);
  };
  for (const k of x) {
    if (k === "machine") MASCHINEN_KEYS.forEach(add);
    else if (typeof k === "string" && GUELTIG.has(k)) add(k as EquipKey);
  }
  return nurLifeFitness ? out.filter(istModell) : ohneDoppelteGeraete(out);
}

/** Beim Einschalten hat eine persönliche Modellauswahl Vorrang. Beim
 * Ausschalten können andere Geräte wieder einzeln ergänzt werden. */
export function mitLifeFitnessModus(ort: GymProfile, an: boolean): GymProfile {
  if (!an) return { ...ort, nurLifeFitness: false };
  const modelle = cleanEquip(ort.equip, true);
  return {
    ...ort,
    equip: modelle.length ? modelle : [...STUDIO_EQUIP],
    nurGeraete: true,
    nurLifeFitness: true,
    ...(ort.id === ORT_STUDIO_ID && !modelle.length ? { studioLF1: true } : {}),
  };
}

export const LF_GEWICHTSSTUFE = 2.5;

/** Die Maschinen haben eine eigene Stufe. Die vorherige Ortsstufe bleibt
 * gespeichert, falls der Nutzer „Nur Life Fitness“ wieder ausschaltet. */
export function gewichtsstufe(
  ort: Pick<GymProfile, "weightStep" | "nurLifeFitness" | "lifeFitnessWeightStep"> | null | undefined,
  settings: Pick<AppSettings, "weightStep">,
): number {
  const stufen = ort?.nurLifeFitness
    ? [ort.lifeFitnessWeightStep, LF_GEWICHTSSTUFE]
    : [ort?.weightStep, settings.weightStep];
  for (const v of stufen) {
    if (typeof v === "number" && Number.isFinite(v) && v > 0) return v;
  }
  return 2.5;
}

/** Geräte und Trainingsregeln eines Orts, auch für noch unbereinigte Entwürfe. */
export function hasFuer(g: Pick<GymProfile, "equip" | "nurGeraete" | "nurLifeFitness" | "studioHanteln">): (k: string) => boolean {
  const nurLF = g.nurLifeFitness === true;
  const vorhanden = ortFunktionen(nurLF ? g.equip.filter(istModell) : g.equip);
  if (nurLF) vorhanden.add(NUR_LIFE_FITNESS);
  if (nurLF && g.studioHanteln) {
    for (const k of [STUDIO_HANTELN, "db", "bar", "bench"]) vorhanden.add(k);
  }
  if (nurLF || g.nurGeraete) vorhanden.add(NUR_GERAETE);
  return (k) => vorhanden.has(k);
}

export const istStudio = (g: GymProfile) => /studio/i.test(g.name);

const equipKey = (equip: readonly string[]) => [...equip].sort().join(",");

/** Erkennt Ortswechsel UND Geräte-Änderungen am selben Ort (inkl. „nur an
 *  Geräten“). Mit `ausgeblendet` auch eine geänderte Auswahl im Katalog: wer
 *  Übungen ein- oder ausblendet, bekommt die Einheit neu zusammengestellt.
 *  Ohne ausgeblendete Übungen bleibt die Signatur wie bisher. */
export function ortSignatur(
  g: Pick<GymProfile, "id" | "equip" | "nurGeraete" | "nurLifeFitness" | "studioHanteln">,
  ausgeblendet?: readonly string[],
): string {
  const ort = `${g.id}|${equipKey(g.equip)}${g.nurGeraete ? "|nurGeraete" : ""}${g.nurLifeFitness ? "|nurLifeFitness" : ""}${g.studioHanteln ? "|hanteln" : ""}`;
  if (!ausgeblendet?.length) return ort;
  let h = 5381;
  for (const ch of [...ausgeblendet].sort().join(",")) h = ((h << 5) + h + ch.charCodeAt(0)) >>> 0;
  return `${ort}|aus:${ausgeblendet.length}:${h.toString(36)}`;
}

/** Geräte-Namen in Listenreihenfolge (für Anzeige und ATLAS). */
export function geraeteLabels(equip: readonly EquipKey[]): string[] {
  const keys = new Set(ohneDoppelteGeraete(equip));
  return ALLE_GERAETE.filter((e) => keys.has(e.key)).map((e) => e.label);
}

/** Piktogramm-Muster eines Orts: Maschinen/Kabel → Zug am Gerät, freie
 *  Gewichte → Hüftschwung, sonst Kniebeuge. */
export function ortMuster(g: Pick<GymProfile, "equip">): Pattern {
  if ([...ortFunktionen(g.equip)].some((k) => k.startsWith("m_") || k.startsWith("zug_") || k === "cable")) return "vpull";
  if (g.equip.includes("kb") || g.equip.includes("db") || g.equip.includes("bar")) return "hinge";
  return "squat";
}

/**
 * Ortsname, den es noch nicht gibt: „Zuhause“ → „Zuhause 2“, wenn ein anderer
 * Ort schon so heißt (Groß/Klein egal). Gleichnamige Orte sind in der
 * Ortswahl nicht zu unterscheiden, `ensureOrte` legt sie beim nächsten Laden
 * zusammen. `ausserId` = der Ort, der gerade umbenannt wird.
 */
export function freierOrtsname(
  name: string,
  gyms: readonly Pick<GymProfile, "id" | "name">[],
  ausserId?: string,
): string {
  const vergeben = new Set(gyms.filter((g) => g.id !== ausserId).map((g) => g.name.toLowerCase()));
  if (!vergeben.has(name.toLowerCase())) return name;
  for (let n = 2; ; n++) {
    const kandidat = `${name} ${n}`;
    if (!vergeben.has(kandidat.toLowerCase())) return kandidat;
  }
}

export interface OrteErgebnis {
  gyms: GymProfile[];
  settings: AppSettings;
  /** Etwas wurde repariert/migriert — der Aufrufer persistiert. */
  changed: boolean;
}

/**
 * Bringt die Orte in einen gültigen Zustand. Pur, läuft in `loadAll` (und
 * nach einem Import), BEVOR die Oberfläche rendert:
 * · keine Orte → „Zuhause“ aus der geladenen Geräteliste
 * · „Mein Gym“ (alter Auto-Name) heißt jetzt „Zuhause“
 * · Je Name bleibt ein Ort (Dubletten aus dem Cloud-Merge oder aus einem
 *   alten Profil): der aktive, sonst der vorbelegte, sonst der erste
 * · Erstlauf (`orteM1` fehlt): der aktive Ort übernimmt einmalig die flache
 *   Liste (die bis dahin die Wahrheit war), „Studio“ kommt dazu, wenn es
 *   keinen Studio-Ort gibt. Danach `orteM1` — ein gelöschtes Studio kommt
 *   nicht wieder.
 * · `activeGymId` zeigt immer auf einen vorhandenen Ort.
 */
export function ensureOrte(
  gymsIn: readonly GymProfile[],
  equipFlat: readonly EquipKey[],
  settings: AppSettings,
): OrteErgebnis {
  const erstlauf = !settings.orteM1;
  const geraeteErstlauf = !settings.geraeteM1;
  let gyms: GymProfile[] = gymsIn.map((g) => {
    const name = typeof g.name === "string" && g.name.trim() ? g.name.trim() : "Ort";
    const ort: GymProfile = { ...g, name: name === ALT_NAME ? "Zuhause" : name, equip: cleanEquip(g.equip) };
    if (ort.nurGeraete !== true) delete ort.nurGeraete;
    if (typeof ort.nurLifeFitness !== "boolean") delete ort.nurLifeFitness;
    delete ort.studioHanteln;
    return ort;
  });

  // Je Name bleibt EIN Ort. Zwei „Zuhause“ entstehen, wenn ein altes Profil
  // („Mein Gym“, eigene Id) und der vorbelegte Ort zusammenkommen; in der
  // Ortswahl lassen sie sich nicht unterscheiden. Es bleibt der gerade aktive,
  // sonst der vorbelegte, sonst der erste, mit SEINEN Geräten.
  const rang = (g: GymProfile) =>
    g.id === settings.activeGymId ? 0 : g.id === ORT_ZUHAUSE_ID || g.id === ORT_STUDIO_ID ? 1 : 2;
  const bleibt = new Map<string, GymProfile>();
  for (const g of gyms) {
    const k = g.name.toLowerCase();
    const bisher = bleibt.get(k);
    if (!bisher || rang(g) < rang(bisher)) bleibt.set(k, g);
  }
  gyms = gyms.filter((g) => bleibt.get(g.name.toLowerCase()) === g);

  if (gyms.length === 0) {
    gyms = [{ id: ORT_ZUHAUSE_ID, name: "Zuhause", equip: cleanEquip(equipFlat) }];
  } else if (erstlauf) {
    const aid = gyms.some((g) => g.id === settings.activeGymId)
      ? settings.activeGymId
      : gyms[0].id;
    // Die Modellwahl kam erst nach der Ortsmigration. Fehlt im Backup nur
    // das Flag, darf eine veraltete flache Liste den Ort nicht überschreiben.
    gyms = gyms.map((g) => g.id === aid && g.nurLifeFitness === undefined && !g.studioLF1 && !g.equip.some(istModell)
      ? { ...g, equip: cleanEquip(equipFlat) }
      : g);
  }

  if (erstlauf && !gyms.some(istStudio) && !gyms.some((g) => g.id === ORT_STUDIO_ID))
    gyms = [...gyms, { id: ORT_STUDIO_ID, name: "Studio", equip: [] }];

  // Nur das voreingestellte Studio automatisch umstellen. Wer dort nach
  // Übernahme der alten Vorlage alle Modelle abgewählt hat, behält die Wahl.
  gyms = gyms.map((g) => {
    if (g.nurLifeFitness === true) return mitLifeFitnessModus(g, true);
    if (g.id !== ORT_STUDIO_ID || g.nurLifeFitness === false) return g;
    if (g.studioLF1 && !g.equip.some(istModell)) return mitLifeFitnessModus(g, false);
    return mitLifeFitnessModus(g, true);
  });

  let next = settings;
  if (erstlauf) next = { ...next, orteM1: true };
  if (geraeteErstlauf) next = { ...next, geraeteM1: true };
  const studio = nurStudioOrt(gyms, next);
  if (studio && next.activeGymId !== studio.id)
    next = { ...next, activeGymId: studio.id };
  else if (!gyms.some((g) => g.id === next.activeGymId))
    next = { ...next, activeGymId: gyms[0].id };

  const changed =
    next !== settings || JSON.stringify(gyms) !== JSON.stringify(gymsIn);
  return { gyms, settings: next, changed };
}
