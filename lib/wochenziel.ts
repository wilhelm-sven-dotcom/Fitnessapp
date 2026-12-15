import { WOCHENZIEL } from "@/lib/training-science";
import type { LoggedSession } from "@/lib/types";
import { TAG_MS, weekStartMon } from "@/lib/zeit";

const VORWOCHEN = 4;
const MAX_TAGE = 6;

export interface Wochenstand {
  /** Krafttage dieser Woche, Montag bis Sonntag. */
  tage: boolean[];
  anzahl: number;
  ziel: number;
  grund: string;
  /** Alle geleisteten Kraftsätze und der übliche Umfang regulärer Krafttage. */
  saetze: number;
  saetzeProTag: number | null;
}

interface Woche {
  tage: Set<number>;
  normal: Set<number>;
  saetze: number;
  normaleSaetze: number;
}

// Lokale Tagesnummern bleiben auch bei Zeitumstellungen lückenlos.
const tag = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / TAG_MS;

function arbeitssaetze(s: LoggedSession): number {
  let n = 0;
  for (const ex of s.exercises ?? []) {
    if (ex.unit === "Min") continue;
    for (const st of ex.sets ?? []) {
      const reps = Number(st.reps);
      if (!st.warmup && Number.isFinite(reps) && reps > 0) n++;
    }
  }
  return n;
}

function median(werte: number[]): number {
  werte.sort((a, b) => a - b);
  const m = Math.floor(werte.length / 2);
  return werte.length % 2 ? werte[m] : (werte[m - 1] + werte[m]) / 2;
}

function zielFuer(aktiv: Woche[], pause: boolean) {
  if (aktiv.length >= 2) {
    const werte = aktiv.map((w) => w.normal.size);
    // Bei zwei sehr unterschiedlichen Wochen ist die höhere noch kein Trend.
    const typisch =
      werte.length === 2 && Math.abs(werte[0] - werte[1]) > 1
        ? Math.min(...werte)
        : Math.round(median(werte));
    return {
      ziel: Math.min(MAX_TAGE, typisch),
      grund: `Dein Ziel berechnet sich aus ${aktiv.length} aktiven Vorwochen. Jeder Krafttag zählt einmal.`,
      saetzeProTag: median(aktiv.map((w) => w.normaleSaetze / w.normal.size)),
    };
  }
  if (pause) {
    return {
      ziel: Math.min(2, aktiv[0]?.normal.size ?? 1),
      grund:
        "Nach deiner Pause steigst du ruhig ein. Zwei aktive Wochen zeigen deinen neuen Rhythmus.",
      saetzeProTag: null,
    };
  }
  return {
    ziel: WOCHENZIEL,
    grund: "Nach zwei abgeschlossenen Wochen mit Krafttraining passt sich dein Startziel an.",
    saetzeProTag: null,
  };
}

/**
 * Aktuelle Woche zuerst. Jedes Ziel entsteht nur aus den damals bereits
 * abgeschlossenen Vorwochen. Ein zusätzlicher Besuch verschiebt weder das
 * heutige Ziel noch das einer früheren Woche. Ein Scan für die ganze Reihe.
 */
export function wochenverlauf(
  log: readonly LoggedSession[],
  ref: Date,
  wochen: number,
): Wochenstand[] {
  const montag = tag(weekStartMon(ref));
  const daten = new Map<number, Woche>();
  let aelteste = -1;
  for (const s of log) {
    const d = new Date(s.date);
    if (!Number.isFinite(d.getTime()) || d > ref) continue;
    const abstand = tag(d) - montag;
    const index = -Math.floor(abstand / 7);
    if (index >= wochen + VORWOCHEN && aelteste >= wochen + VORWOCHEN) continue;
    const saetze = arbeitssaetze(s);
    if (!saetze) continue;
    aelteste = Math.max(aelteste, index);
    if (index >= wochen + VORWOCHEN) continue;
    const w = daten.get(index) ?? {
      tage: new Set<number>(),
      normal: new Set<number>(),
      saetze: 0,
      normaleSaetze: 0,
    };
    const wochentag = abstand + 7 * index;
    w.tage.add(wochentag);
    w.saetze += saetze;
    if (!s.isBackReset && !s.isDeload && !s.isExam) {
      w.normal.add(wochentag);
      w.normaleSaetze += saetze;
    }
    daten.set(index, w);
  }

  return Array.from({ length: wochen }, (_, index) => {
    const woche = daten.get(index);
    const aktiv: Woche[] = [];
    let leer = 0;
    let pause = false;
    for (let i = 1; i <= VORWOCHEN; i++) {
      const w = daten.get(index + i);
      if (!w) {
        leer++;
        if (leer >= 2) {
          pause = aelteste > index + i;
          break;
        }
      } else {
        leer = 0;
        if (w.normal.size) aktiv.push(w);
      }
    }
    return {
      tage: Array.from({ length: 7 }, (_, i) => woche?.tage.has(i) ?? false),
      anzahl: woche?.tage.size ?? 0,
      saetze: woche?.saetze ?? 0,
      ...zielFuer(aktiv, pause),
    };
  });
}

/** Stand vom Wochenanfang bis einschließlich jetzt. */
export function wochenziel(log: readonly LoggedSession[], ref = new Date()): Wochenstand {
  return wochenverlauf(log, ref, 1)[0];
}

/** Für Rückblicke, deren Bezugsdatum auch der Montag der Zielwoche sein kann. */
export function ganzeWoche(log: readonly LoggedSession[], ref: Date): Wochenstand {
  const ende = weekStartMon(ref);
  ende.setDate(ende.getDate() + 7);
  ende.setMilliseconds(-1);
  return wochenziel(log, ende);
}

export function krafttageDerWoche(log: readonly LoggedSession[], ref: Date): number {
  return ganzeWoche(log, ref).anzahl;
}
