import { schontMuskeln } from "@/lib/erholung";
import { fmtGewicht } from "@/lib/format";
import { phaseState, type PhaseState } from "@/lib/periodization";
import { band } from "@/lib/readiness";
import { workSets } from "@/lib/stats";
import type { Exercise, GymProfile, LoggedSession, Muscle, SessionExercise } from "@/lib/types";
import { gleicherOrt } from "@/lib/varianten";
import { muscleOf } from "@/lib/volume";
import { TAG_MS } from "@/lib/zeit";

export interface PlateauOptionen {
  ort?: Pick<GymProfile, "id" | "name"> | null;
  phase?: PhaseState;
  ref?: Date;
  disabled?: readonly string[];
  geschont?: readonly Muscle[];
}

/** Wiederholungen und Reserve sind Mittelwerte je Arbeitssatz bei derselben Last. */
export interface Vergleichstag {
  exId: string;
  modell?: SessionExercise["modell"];
  name: string;
  ort?: string;
  ortId?: string;
  date: string;
  saetze: number;
  gewicht: number;
  wdh: number;
  rir?: number;
  notiz?: string;
  minReserve?: number;
  minWdh: number;
}

export interface Plateau extends Omit<Vergleichstag, "date" | "notiz" | "minReserve" | "minWdh"> {
  muskel: Muscle;
  tage: number;
  seit: string;
  zuletzt: string;
  grund: string;
  tipp: string;
  /** Längerer Stillstand trotz dokumentierter Reserve. Kein automatischer Tausch. */
  wechselSinnvoll?: boolean;
  verlauf: Pick<Vergleichstag, "date" | "wdh" | "rir">[];
}

// Kalendertage am Ort des Nutzers, auch bei Zeitumstellung.
const tag = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / TAG_MS;
const norm = (s?: string) => s?.trim().replace(/\s+/g, " ").toLowerCase() || undefined;
const mittel = (werte: number[]) => werte.reduce((a, b) => a + b, 0) / werte.length;

/** Die Orts-ID bleibt bei Umbenennung stabil. Altdaten nur über den Namen bündeln. */
export function vergleichsKey(t: Pick<Vergleichstag, "exId" | "ortId" | "ort">): string {
  return JSON.stringify([t.exId, t.ortId || null, t.ortId ? null : norm(t.ort)]);
}

function leistung(e: SessionExercise) {
  const arbeit = workSets(e.sets);
  if (arbeit.length < 2) return null;
  const gewicht = Number(arbeit[0].weight);
  if (!Number.isFinite(gewicht) || gewicht <= 0 || arbeit.some((s) => Number(s.weight) !== gewicht))
    return null;
  const reps = arbeit.map((s) => Number(s.reps));
  if (reps.some((n) => !Number.isInteger(n) || n <= 0)) return null;
  const reserve = arbeit.map((s) => s.rir).filter((n): n is number => n != null);
  // Nie einen einzelnen RIR-Wert auf die restlichen Sätze übertragen.
  if (reserve.length && (reserve.length !== arbeit.length ||
    reserve.some((n) => !Number.isFinite(n) || n < 0 || n > 4))) return null;
  const rir = reserve.length ? mittel(reserve) : undefined;
  if (rir != null && rir >= 3) return null;
  return {
    gewicht, saetze: arbeit.length, wdh: mittel(reps), minWdh: Math.min(...reps),
    rir,
    minReserve: reserve.length ? Math.min(...reserve) : undefined,
    notiz: norm(e.note),
  };
}

interface Termin {
  tag: number;
  zeit: number;
  wert: Vergleichstag | null;
}

/** Ein ausgelassener oder leichter Trainingstag kann eine Serie unterbrechen.
 *  Er darf nicht durch Herausfiltern zwei unpassende Phasen verbinden. */
function termine(log: readonly LoggedSession[], allLib: readonly Exercise[], opts: PlateauOptionen) {
  const jetzt = opts.ref?.getTime() ?? Date.now();
  const { ort } = opts;
  const erlaubt = new Map(allLib.filter((e) =>
    e.weighted && e.unit === "Wdh" && !opts.disabled?.includes(e.id),
  ).map((e) => [e.id, e]));
  const gruppen = new Map<string, Map<number, Termin>>();
  for (const s of log) {
    const date = new Date(s.date);
    const zeit = date.getTime();
    if (!Number.isFinite(zeit) || zeit > jetzt || (ort && !gleicherOrt(s, ort.name, ort.id))) continue;
    const datum = tag(date);
    const ortId = ort?.id ?? s.ortId;
    const ortName = ort?.name ?? s.ort;
    const leicht = s.isDeload || s.isExam || s.isBackReset ||
      (s.readiness && band(s.readiness.score) === "low") ||
      (s.backTraffic && s.backTraffic !== "green");
    for (const e of s.exercises ?? []) {
      const ex = erlaubt.get(e.id);
      if (!ex || e.unit !== "Wdh") continue;
      const key = vergleichsKey({ exId: e.id, ortId, ort: ortName });
      const tage = gruppen.get(key) ?? new Map<number, Termin>();
      gruppen.set(key, tage);
      const alt = tage.get(datum);
      if (alt && alt.zeit > zeit) continue;
      const messung = leicht ? null : leistung(e);
      const wert = messung && { exId: e.id, name: ex.name, ort: ortName, ortId, date: s.date, modell: e.modell, ...messung };
      tage.set(datum, { tag: datum, zeit, wert });
    }
  }
  return [...gruppen.values()].map((tage) => [...tage.values()].sort((a, b) => a.zeit - b.zeit));
}

/** Gleiche Datenbasis für den Monatsvergleich, ohne Mindestanzahl oder Altersgrenze. */
export function vergleichstage(
  log: readonly LoggedSession[], allLib: readonly Exercise[], opts: PlateauOptionen = {},
): Vergleichstag[] {
  return termine(log, allLib, opts).flat().sort((a, b) => a.zeit - b.zeit)
    .flatMap((t) => t.wert ? [t.wert] : []);
}

// Kleine Tagesunterschiede tolerieren. Ein Plus in der zweiten Hälfte oder
// beim jüngsten Termin ist ein Grund, den Hinweis zurückzustellen.
function stabil(werte: number[]) {
  const n = Math.floor(werte.length / 2);
  const vorher = werte.slice(0, n);
  const zuletzt = werte.slice(-n);
  const aktuell = werte[werte.length - 1];
  const delta = mittel(zuletzt) - mittel(vorher);
  return Math.max(...werte) - Math.min(...werte) <= 1 &&
    delta <= 0 && delta >= -0.5 && Math.max(...werte) <= Math.max(...vorher) &&
    aktuell >= mittel(vorher) - 0.5 && aktuell <= werte[werte.length - 2];
}

function unveraendert(serie: Vergleichstag[]) {
  return stabil(serie.map((t) => t.wdh)) &&
    (serie[0].rir == null || stabil(serie.map((t) => t.rir!)));
}

function naechsterSchritt(ex: Exercise, wert: Vergleichstag, schonen: boolean) {
  if (schonen) return "Heute ist Erholung eingeplant. Lass die Übung aus und prüfe beim nächsten Training, wie sich das bisherige Gewicht anfühlt.";
  if (wert.rir == null)
    return "Notiere beim nächsten Mal nach jedem Satz, wie viele Wiederholungen noch möglich gewesen wären. So erkennst du, ob dir die Übung leichter fällt.";
  if (wert.minReserve === 0 || wert.rir <= 1 || wert.minWdh < ex.repLow)
    return "Nimm dir die volle Satzpause. Wähle die Last so, dass du am Satzende noch ein bis zwei saubere Wiederholungen schaffen würdest.";
  if (wert.minWdh >= ex.repHigh)
    return "Du erreichst in allen Sätzen das obere Wiederholungsziel. Teste erholt die kleinste höhere Stufe, sofern du im Zielbereich bleibst und noch Reserve hast.";
  return "Versuche beim nächsten Mal mit demselben Gewicht in einem Satz eine saubere Wiederholung mehr. Lass dabei noch eine Wiederholung in Reserve.";
}

/**
 * Konservative Hinweisschwelle, keine Diagnose. Mindestens vier verschiedene
 * Tage über mindestens zwei Wochen, ohne Lücken von mehr als einer Woche.
 * Verglichen werden gleiche Last, Satzzahl und Hilfsmittel statt alter Rekorde.
 */
export function erkennePlateaus(
  log: readonly LoggedSession[], allLib: readonly Exercise[], opts: PlateauOptionen = {},
): Plateau[] {
  const ref = opts.ref ?? new Date();
  const phase = opts.phase ?? phaseState({}, log, ref);
  if (phase.due || phase.returning || phase.phase === "entlastung") return [];
  const heute = tag(ref);
  // Auch eine Entlastung, bei der die Übung komplett ausfiel, trennt zwei
  // Trainingsblöcke. Der Monatsvergleich behält die früheren Leistungen.
  let letzteEntlastung = -Infinity;
  for (const s of log) {
    if (!s.isDeload && !s.isBackReset) continue;
    const date = new Date(s.date);
    if (date <= ref) letzteEntlastung = Math.max(letzteEntlastung, tag(date));
  }
  const hinweise: Plateau[] = [];
  for (const tage of termine(log, allLib, { ...opts, ref })) {
    const letzter = tage[tage.length - 1];
    const aktuell = letzter.wert;
    if (!aktuell || heute - letzter.tag >= 7) continue;
    const ex = allLib.find((e) => e.id === aktuell.exId)!;
    let serie: Vergleichstag[] = [];
    let kurz: Vergleichstag[] | undefined;
    let wechselSinnvoll = false;
    for (let i = tage.length - 1; i >= 0; i--) {
      const { wert } = tage[i];
      if (!wert || tage[i].tag <= letzteEntlastung || (tage[i + 1] && tage[i + 1].tag - tage[i].tag > 7) ||
        wert.gewicht !== aktuell.gewicht || wert.saetze !== aktuell.saetze || wert.modell !== aktuell.modell ||
        wert.notiz !== aktuell.notiz || (wert.rir == null) !== (aktuell.rir == null)) break;
      serie.unshift(wert);
      const dauer = letzter.tag - tage[i].tag;
      if (serie.length < 4 || dauer < 14) continue;
      // Das kurze Fenster bleibt maßgeblich. Eine ältere Phase darf weder
      // einen aktuellen Fortschritt verdecken noch den normalen Tipp löschen.
      if (!kurz) {
        if (!unveraendert(serie)) break;
        kurz = serie.slice();
        if (aktuell.rir == null || aktuell.minWdh >= ex.repHigh || !schontMuskeln(ex, opts.geschont)) break;
      }
      // Vorsichtige Vorschlagsschwelle. Bei fehlender Reserve, zu hoher
      // Last oder einem abweichenden Trend gilt weiter der kurze Hinweis.
      if (serie.length >= 6 && dauer >= 21) {
        wechselSinnvoll = serie.every(t => (t.minReserve ?? 0) >= 1 && (t.rir ?? 0) > 1 && t.minWdh >= ex.repLow)
          && unveraendert(serie);
        break;
      }
    }
    if (!kurz) continue;
    if (!wechselSinnvoll) serie = kurz;
    const { exId, name, ort, ortId, gewicht, saetze, wdh, rir } = aktuell;
    const muskel = muscleOf(ex).primary;
    const grund = `An ${serie.length} Trainingstagen hast du jeweils ${saetze} Sätze mit ${fmtGewicht(gewicht)} kg gemacht. ` +
      (rir == null ? "Die Wiederholungen blieben ähnlich. Angaben zur Reserve fehlen." : "Wiederholungen und Reserve blieben ähnlich.");
    hinweise.push({
      exId, name, ort, ortId, gewicht, saetze, wdh, rir, muskel, grund,
      tage: serie.length, seit: serie[0].date, zuletzt: aktuell.date, wechselSinnvoll,
      tipp: naechsterSchritt(ex, aktuell, !schontMuskeln(ex, opts.geschont)),
      verlauf: serie.map(({ date, wdh, rir }) => ({ date, wdh, rir })),
    });
  }
  return hinweise.sort((a, b) => Date.parse(b.zuletzt) - Date.parse(a.zuletzt));
}
