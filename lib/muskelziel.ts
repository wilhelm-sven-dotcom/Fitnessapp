import type { Monatsvergleich } from "@/lib/monatscheck";
import type { PhaseState } from "@/lib/periodization";
import type { Exercise, LoggedSession, Muscle } from "@/lib/types";
import { muscleOf, MUSCLE_ORDER, volumeTargetFor } from "@/lib/volume";
import { wochenziel } from "@/lib/wochenziel";

export interface MuskelBilanz {
  muskel: Muscle;
  direkt: number;
  indirekt: number;
  saetze: number;
  ziel: { min: number; max: number };
  proWoche?: number;
  vorher?: number;
  status: string;
  rat: string;
  leistung?: Monatsvergleich;
}

function umfang(
  log: readonly LoggedSession[], byId: ReadonlyMap<string, Exercise>, ab: Date, bis: Date,
) {
  const werte = new Map(MUSCLE_ORDER.map(m => [m, { direkt: 0, indirekt: 0 }]));
  const tage = new Set<number>();
  let schonung = false;
  for (const s of log) {
    const d = new Date(s.date);
    if (!(d >= ab && d <= bis)) continue;
    if (s.isBackReset || s.isDeload || (s.backTraffic && s.backTraffic !== "green")) schonung = true;
    if (s.isBackReset || s.isDeload || s.isExam) continue;
    for (const eintrag of s.exercises ?? []) {
      const ex = byId.get(eintrag.id);
      if (!ex || ex.pattern === "cardio" || eintrag.unit === "Min") continue;
      const n = eintrag.sets?.filter(satz => !satz.warmup && Number.isFinite(Number(satz.reps)) && Number(satz.reps) > 0).length;
      if (!n) continue;
      tage.add(d.getDate());
      const { primary, secondary } = muscleOf(ex);
      const direkt = werte.get(primary);
      const indirekt = secondary && secondary !== primary && werte.get(secondary);
      if (direkt) direkt.direkt += n;
      if (indirekt) indirekt.indirekt += n;
    }
  }
  return { werte, tage: tage.size, schonung };
}

function einordnung(
  proWoche: number | undefined, ziel: MuskelBilanz["ziel"], leistung: Monatsvergleich | undefined,
  schonen: boolean, genug: boolean,
) {
  if (leistung?.befund === "erholung")
    return { status: "Erholung prüfen", rat: "Die Leistung ist zuletzt gesunken. Plane erst mehr Erholung ein, bevor du weitere Sätze ergänzt." };
  if (!genug || proWoche == null)
    return { status: "Noch offen", rat: "Eine erste Einschätzung zum Umfang gibt es nach zwei Wochen und drei regulären Krafttagen im Monat." };
  if (proWoche > ziel.max)
    return { status: "Hoher Umfang", rat: "Prüfe, wie gut du dich erholst. Bei anhaltender Müdigkeit lass einen Satz weg und beobachte deine Leistung." };
  if (schonen)
    return { status: "Erholung zuerst", rat: "Lass dir Zeit beim Wiedereinstieg. Ausgelassene Sätze brauchst du nicht nachzuholen." };
  if (leistung?.befund === "fortschritt")
    return { status: "Leistung steigt", rat: "Du hast die Steigerung bestätigt. Behalte den bisherigen Umfang zunächst bei." };
  if (proWoche < ziel.min)
    return { status: "Wenig Umfang", rat: "Wenn das dein Fokus ist und du dich gut erholst, teste einen zusätzlichen Satz pro Woche." };
  if (leistung?.befund === "plateau")
    return { status: "Leistung stagniert", rat: "Der Umfang liegt im Zielbereich. Prüfe zuerst Pausen und Technik." };
  return { status: "Im Zielbereich", rat: "Halte diesen Umfang und beobachte, ob dir die Übung mit der Zeit leichter fällt." };
}

// Bei laufenden Monaten nur den gleichen Abschnitt im Vormonat betrachten.
// Kalenderdaten statt Millisekunden berücksichtigen Sommerzeit und Schaltjahre.
// Der Wochenschnitt beschreibt den bisherigen Zeitraum, ohne Hochrechnung bis Monatsende.
export function muskelbilanz(
  log: readonly LoggedSession[], byId: ReadonlyMap<string, Exercise>, start: Date, bis: Date,
  laufend: boolean, vergleiche: Monatsvergleich[], phase?: PhaseState,
): MuskelBilanz[] {
  if (bis < start) return [];
  const alt = new Date(start.getFullYear(), start.getMonth() - 1, 1);
  const endeAlt = new Date(start.getTime() - 1);
  if (laufend && bis.getDate() <= endeAlt.getDate()) {
    endeAlt.setDate(bis.getDate());
    endeAlt.setHours(bis.getHours(), bis.getMinutes(), bis.getSeconds(), bis.getMilliseconds());
  }
  const jetzt = umfang(log, byId, start, bis);
  const vorher = umfang(log, byId, alt, endeAlt);
  const zielTage = wochenziel(log, bis).ziel;
  const genug = jetzt.tage >= 3 && bis.getDate() >= 14;
  const schonen = !!(jetzt.schonung || phase?.due || phase?.returning || phase?.phase === "entlastung");
  return MUSCLE_ORDER.map(muskel => {
    const { direkt, indirekt } = jetzt.werte.get(muskel)!;
    const v = vorher.werte.get(muskel)!;
    const ziel = volumeTargetFor(muskel, zielTage);
    const saetze = direkt + indirekt / 2;
    const proWoche = bis.getDate() >= 7 ? saetze * 7 / bis.getDate() : undefined;
    const frueher = vorher.tage && endeAlt.getDate() >= 7
      ? (v.direkt + v.indirekt / 2) * 7 / endeAlt.getDate() : undefined;
    const gruppe = vergleiche.filter(x => x.muskel === muskel);
    const leistung = gruppe.find(x => x.befund === "erholung") ??
      gruppe.find(x => x.befund !== "offen") ?? gruppe[0];
    const befund = einordnung(proWoche, ziel, leistung, schonen, genug);
    return {
      muskel, direkt, indirekt, saetze, ziel, proWoche, vorher: frueher, leistung,
      ...befund,
    };
  });
}
