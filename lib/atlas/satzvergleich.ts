import { istGeraeteUebung } from "@/lib/exercises";
import { eindeutigesModell } from "@/lib/life-fitness";
import { band } from "@/lib/readiness";
import { workSets } from "@/lib/stats";
import type { Exercise, GymProfile, LoggedSession, SetEntry } from "@/lib/types";
import { TAG_MS } from "@/lib/zeit";

export interface SatzVergleich {
  log: readonly LoggedSession[];
  ort: GymProfile | null | undefined;
  hinweis?: string;
  jetzt?: number;
}

const tag = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / TAG_MS;
const notiz = (s?: string) => typeof s === "string" ? s.trim().toLowerCase() : "";

/** Nur direkt aufeinanderfolgende Arbeitssätze bei gleichbleibender Last.
 * Eine Erhöhung des Gewichts allein erklärt oft schon weniger Wiederholungen. */
function satzpaar(reihe: SetEntry[], i: number) {
  const a = reihe[i - 1];
  const b = reihe[i];
  if (!a || !b || a.rir == null || b.rir == null) return;
  const kg = Number(a.weight);
  const start = Number(a.reps);
  const ende = Number(b.reps);
  if (!Number.isFinite(kg) || kg <= 0 || kg !== Number(b.weight) ||
      ![start, ende].every(n => Number.isInteger(n) && n >= 3 && n <= 30) ||
      ![a.rir, b.rir].every(n => Number.isInteger(n) && n >= 0 && n <= 4)) return;
  const verlust = start - ende;
  // Wer früher mit mehr Reserve stoppt, verliert nicht zwingend Leistung.
  return { kg, start, rir: a.rir, verlust, mitReserve: verlust + a.rir - b.rir, pause: b.pauseDavorSek };
}

/** Die eigene Schwankung ist der Maßstab. Frühestens nach drei verschiedenen
 * Trainingstagen eine freiwillige Anpassung anbieten, ohne eine Ursache für
 * den Rückgang zu behaupten. Aus den Rohdaten neu rechnen, auch nach Korrekturen. */
export function persoenlicherAbfall(
  ex: Exercise, sets: SetEntry[], index: number, vergleich: SatzVergleich,
): string | undefined {
  const { log, ort, hinweis, jetzt = Date.now() } = vergleich;
  if (!ort || !ort.id || !ex.weighted || ex.unit !== "Wdh" ||
      (sets[index]?.rir !== 0 && sets[index]?.rir !== 1)) return;
  const arbeit = workSets(sets.slice(0, index + 1));
  const position = arbeit.length - 1;
  const heute = satzpaar(arbeit, position);
  if (!heute || heute.verlust < 2 || heute.mitReserve < 2) return;
  const modell = eindeutigesModell(ex, ort.equip);
  if (istGeraeteUebung(ex) && !modell) return;
  const datum = tag(new Date(jetzt));
  const tage = new Map<number, boolean>();
  for (const einheit of log) {
    if (einheit.ortId !== ort.id || einheit.isDeload || einheit.isExam || einheit.isBackReset ||
        (einheit.backTraffic && einheit.backTraffic !== "green") ||
        (einheit.readiness && (!Number.isFinite(einheit.readiness.score) ||
          band(einheit.readiness.score) === "low"))) continue;
    const damals = tag(new Date(einheit.date));
    const alter = datum - damals;
    if (!Number.isFinite(alter) || alter <= 0 || alter > 120 || tage.has(damals)) continue;
    const u = einheit.exercises.find(e => e.id === ex.id);
    if (!u || u.unit !== "Wdh" || u.modell !== modell || notiz(u.note) !== notiz(hinweis)) continue;
    const frueher = satzpaar(workSets(u.sets), position);
    if (!frueher || Math.abs(frueher.kg - heute.kg) > heute.kg * 0.1 ||
        Math.abs(frueher.start - heute.start) > 2 || Math.abs(frueher.rir - heute.rir) > 1 ||
        (heute.pause != null && frueher.pause != null && Math.abs(heute.pause - frueher.pause) > 30))
      continue;
    tage.set(damals, heute.verlust - frueher.verlust >= 2 && heute.mitReserve - frueher.mitReserve >= 2);
  }
  const letzte = [...tage].sort(([a], [b]) => b - a).slice(0, 6);
  const anzahl = letzte.filter(([, staerker]) => staerker).length;
  if (anzahl < 3 || anzahl < letzte.length * 0.75) return;
  return `Du verlierst ${heute.verlust} Wdh., mehr als an ${anzahl} ähnlichen Tagen.`;
}
