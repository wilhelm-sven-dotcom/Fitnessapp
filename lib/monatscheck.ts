import { fmtGewicht } from "@/lib/format";
import type { PhaseState } from "@/lib/periodization";
import {
  erkennePlateaus, vergleichsKey, vergleichstage, type Plateau, type Vergleichstag,
} from "@/lib/plateau";
import type { Exercise, LoggedSession, Muscle } from "@/lib/types";
import { muskelbilanz, type MuskelBilanz } from "@/lib/muskelziel";
import { muscleOf, MUSCLE_LABEL } from "@/lib/volume";

type Befund = "fortschritt" | "plateau" | "erholung" | "offen";

export interface Monatsvergleich {
  key: string;
  muskel: Muscle;
  name: string;
  ort?: string;
  befund: Befund;
  tage: number;
  saetze: number;
  von: string;
  bis: string;
  start: string;
  ende: string;
  grund: string;
  tipp: string;
}

export interface Monatsbericht {
  monat: string;
  laufend: boolean;
  tageImMonat: number;
  krafttage: number[];
  saetze: number;
  vergleiche: Monatsvergleich[];
  muskeln: MuskelBilanz[];
}

const monatsname = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric" });
const datum = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit" });
const monatsanfang = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

/** Laufender Monat und alle Monate mit Einträgen, auch über Jahreswechsel hinweg. */
export function monateMitTraining(log: readonly LoggedSession[], ref = new Date()): Date[] {
  const starts = new Set([monatsanfang(ref).getTime()]);
  for (const s of log) {
    const d = new Date(s.date);
    if (d <= ref) starts.add(monatsanfang(d).getTime());
  }
  return [...starts].sort((a, b) => b - a).map((t) => new Date(t));
}

function satz(t: Vergleichstag) {
  return `${fmtGewicht(t.gewicht)} kg × ${fmtGewicht(t.wdh)}`;
}

/** Keine Hochrechnung eines Maximalgewichts. Mehr Last zählt nur, wenn dabei
 * mindestens ebenso viele Wiederholungen mit ähnlicher Reserve gelingen. */
function besser(a: Vergleichstag, b: Vergleichstag) {
  const reservePasst = a.rir == null || b.rir == null
    ? a.rir == null && b.rir == null
    : b.rir >= a.rir - 0.5;
  return reservePasst && b.gewicht >= a.gewicht && b.wdh >= a.wdh &&
    (b.gewicht > a.gewicht || b.wdh > a.wdh);
}

function fortschrittsTipp(letzter: Vergleichstag, phase?: PhaseState) {
  if (phase?.phase === "entlastung" || phase?.due || phase?.returning)
    return "Behalte die Übung bei. Lass dir mit der nächsten Steigerung Zeit, bis du wieder erholt bist.";
  if (letzter.rir == null)
    return "Behalte die Übung bei. Trag auch deine Reserve ein, um den Aufwand besser zu vergleichen.";
  if (letzter.minReserve === 0)
    return "Du warst in mindestens einem Satz am Limit. Lass beim nächsten Mal eine saubere Wiederholung in Reserve.";
  return `Bestätige die ${fmtGewicht(letzter.gewicht)} kg noch einmal mit sauberer Technik. Lass ein bis zwei Wiederholungen in Reserve.`;
}

function bewerte(serie: Vergleichstag[], muskel: Muscle, plateau?: Plateau, phase?: PhaseState): Monatsvergleich {
  const erster = serie[0];
  const letzter = serie[serie.length - 1];
  const davor = serie[serie.length - 2];
  const basis = {
    muskel,
    key: vergleichsKey(letzter),
    name: letzter.name,
    ort: letzter.ort,
    tage: serie.length,
    saetze: letzter.saetze,
    von: datum.format(new Date(erster.date)),
    bis: datum.format(new Date(letzter.date)),
    start: satz(erster),
    ende: satz(letzter),
  };
  // Erst zwei schwächere Tage am Limit ergeben einen Erholungshinweis.
  // Ein einzelner schwerer Satz oder ein Wechsel der Last genügt nicht.
  if (serie.length >= 3 && [davor, letzter].every((t) =>
    t.gewicht === erster.gewicht && t.wdh <= erster.wdh - 1 && t.rir != null && t.rir <= 1,
  )) {
    return {
      ...basis,
      befund: "erholung",
      grund: "Zuletzt zweimal weniger Wiederholungen bei derselben Last und höchstens einer Wiederholung in Reserve.",
      tipp: "Gönn dir vor dieser Übung mehr Pause. Starte etwas leichter und lass zwei Wiederholungen in Reserve.",
    };
  }
  // Ein Plateau kann erst nach einer Steigerung zu Monatsbeginn einsetzen.
  const ab = plateau && serie.find((t) => t.date === plateau.seit);
  if (plateau && ab && plateau.zuletzt === letzter.date) {
    return {
      ...basis, befund: "plateau", tage: plateau.tage, von: datum.format(new Date(ab.date)),
      start: satz(ab), grund: plateau.grund, tipp: plateau.tipp,
    };
  }
  if (serie.length >= 3 && besser(erster, davor) && besser(erster, letzter)) {
    const delta = letzter.gewicht - erster.gewicht;
    return {
      ...basis,
      befund: "fortschritt",
      grund: delta > 0
        ? `+${fmtGewicht(delta)} kg bei mindestens so vielen Wiederholungen`
        : `+${fmtGewicht(letzter.wdh - erster.wdh)} Wdh pro Satz bei gleicher Last`,
      tipp: fortschrittsTipp(letzter, phase),
    };
  }
  return {
    ...basis,
    befund: "offen",
    grund: serie.length < 3 ? "Noch zu wenige Vergleichstage" : "Noch kein eindeutiger Trend",
    tipp: "Halte Ausführung und Satzanzahl gleich und notiere die Reserve je Satz.",
  };
}

/** Immer lokale Kalendermonate. Für einen Rückblick gilt der damalige
 * Monatsletzte als Stichtag, auch für die Aktualität eines Plateaus. */
export function monatscheck(
  log: readonly LoggedSession[],
  allLib: readonly Exercise[],
  monat = new Date(),
  ref = new Date(),
  phase?: PhaseState,
): Monatsbericht {
  const start = monatsanfang(monat);
  const ende = new Date(start.getFullYear(), start.getMonth() + 1, 1);
  const stichtag = new Date(Math.min(ende.getTime() - 1, ref.getTime()));
  const einheiten = log.filter((s) => {
    const d = new Date(s.date);
    return d >= start && d <= stichtag;
  });
  const tage = new Set<number>();
  let saetze = 0;
  for (const s of einheiten) {
    if (s.isBackReset || s.isDeload || s.isExam) continue;
    const vorher = saetze;
    for (const ex of s.exercises ?? []) {
      if (ex.unit === "Min") continue;
      for (const st of ex.sets ?? []) {
        const n = Number(st.reps);
        if (!st.warmup && Number.isFinite(n) && n > 0) saetze++;
      }
    }
    if (saetze > vorher) tage.add(new Date(s.date).getDate());
  }

  const laufend = ref >= start && ref < ende;
  const opts = { ref: stichtag, phase: laufend ? phase : undefined };
  const plateaus = new Map(erkennePlateaus(einheiten, allLib, opts).map((p) => [vergleichsKey(p), p]));
  const serien = new Map<string, Vergleichstag[]>();
  for (const tag of vergleichstage(einheiten, allLib, opts)) {
    const key = vergleichsKey(tag);
    const serie = serien.get(key);
    const vor = serie?.[serie.length - 1];
    if (serie && vor && vor.notiz === tag.notiz && vor.saetze === tag.saetze && vor.modell === tag.modell) serie.push(tag);
    else serien.set(key, [tag]);
  }
  const byId = new Map(allLib.map(e => [e.id, e]));
  const vergleiche = [...serien].map(([key, serie]) =>
    bewerte(serie, muscleOf(byId.get(serie[0].exId)!).primary, plateaus.get(key), opts.phase));
  vergleiche.sort((a, b) => b.tage - a.tage || a.name.localeCompare(b.name, "de"));
  return {
    monat: monatsname.format(start),
    laufend,
    tageImMonat: new Date(ende.getTime() - 1).getDate(),
    krafttage: [...tage].sort((a, b) => a - b),
    saetze,
    vergleiche,
    muskeln: muskelbilanz(log, byId, start, stichtag, laufend, vergleiche, opts.phase),
  };
}

/** Ein Beispiel je Befund für ATLAS. Keine Notizen oder Ortsnamen übernehmen. */
export function monatscheckKurz(
  log: readonly LoggedSession[],
  allLib: readonly Exercise[],
  ref = new Date(),
  phase?: PhaseState,
): string {
  const m = monatscheck(log, allLib, ref, ref, phase);
  const anzahl = m.krafttage.length;
  const kurz = [`Monatscheck ${m.monat} · ${anzahl} ${anzahl === 1 ? "Krafttag" : "Krafttage"} · ${m.saetze} ${m.saetze === 1 ? "Arbeitssatz" : "Arbeitssätze"}`];
  const titel = { erholung: "Erholung prüfen", plateau: "Plateau", fortschritt: "Fortschritt" };
  for (const art of ["erholung", "plateau", "fortschritt"] as const) {
    const v = m.vergleiche.find((e) => e.befund === art);
    if (v) kurz.push(`${titel[art]} · ${v.name} (${v.tage} Tage, ${v.start} → ${v.ende})`);
  }
  if (kurz.length === 1) kurz.push("Noch kein belastbarer Übungstrend.");
  else kurz.push("Je Übung am selben Ort, Ø Wiederholungen pro Satz.");
  for (const wert of m.muskeln.filter(b => b.proWoche != null && b.saetze > 0).slice(0, 4))
    kurz.push(`${MUSCLE_LABEL[wert.muskel]} · Ø ${fmtGewicht(wert.proWoche!)} Sätze pro Woche · ${wert.status}`);
  return kurz.join("\n");
}
