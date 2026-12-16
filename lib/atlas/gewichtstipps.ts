import type { ActiveSessionState } from "@/lib/active-session";
import type { SatzVergleich } from "@/lib/atlas/satzvergleich";
import { istGeraeteUebung } from "@/lib/exercises";
import { eindeutigesModell } from "@/lib/life-fitness";
import { band } from "@/lib/readiness";
import { isFilled, workSets } from "@/lib/stats";
import type { Exercise, GewichtsTipp, GymProfile, LoggedSession, SetEntry } from "@/lib/types";
import { TAG_MS } from "@/lib/zeit";

const reserve = (n: number | undefined) => n != null && Number.isInteger(n) && n >= 0 && n <= 4;
const positiv = (n: number) => Number.isSafeInteger(n) && n > 0;
const notiz = (s?: string) => typeof s === "string" ? s.trim().toLowerCase() : "";
const tag = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / TAG_MS;

/** satz ist die Nummer des Folgesatzes ab 1, ohne Aufwärmsätze. Die
 * Ausgangsdaten gehören genau zu dem Vorschlag, den der Nutzer gesehen hat.
 * Die Leistung danach stammt immer aus dem korrigierbaren Satzprotokoll. */
export function ausgefuehrteTipps(tipps: GewichtsTipp[] | undefined, sets: SetEntry[]): GewichtsTipp[] {
  if (!Array.isArray(tipps)) return [];
  const arbeit = workSets(sets);
  return tipps.filter(t => {
    if (!t || !positiv(t.satz) || t.satz < 2 || t.satz > arbeit.length ||
        !positiv(t.min) || !positiv(t.max) || t.min > t.max ||
        !Number.isFinite(t.von) || !Number.isFinite(t.auf) || t.von <= 0 || t.auf <= 0 ||
        !positiv(t.wdh) || (t.reserve != null && !reserve(t.reserve))) return false;
    const a = arbeit[t.satz - 2];
    const b = arbeit[t.satz - 1];
    return arbeit.slice(0, t.satz).every(isFilled) &&
      Number(a.weight) === t.von && Number(a.reps) === t.wdh && a.rir === t.reserve &&
      Number(b.weight) === t.auf && positiv(Number(b.reps));
  });
}

export function gespeicherteGewichtTipps(st: ActiveSessionState, id: string): GewichtsTipp[] {
  if (st.backSafe || st.session.supersatz?.includes(id) ||
      (st.session.variant && st.session.variant !== "normal")) return [];
  return ausgefuehrteTipps(st.gewichtTipps?.[id], st.entries[id] ?? []);
}

/** Eine übernommene Last ist nur bei erreichter Untergrenze und verbleibender
 * Reserve ein Erfolg. Freiwillig vorzeitig beendete Sätze bleiben offen. */
function ergebnisse(log: readonly LoggedSession[], katalog: ReadonlyMap<string, Exercise>,
  ort: GymProfile, notizen: Record<string, string | undefined>, bis: number) {
  const daten = [];
  for (const s of log) {
    const datum = tag(new Date(s.date));
    if (s.ortId !== ort.id || !Number.isFinite(datum) || datum > bis || bis - datum >= 42 ||
        s.isDeload || s.isExam || s.isBackReset || (s.backTraffic && s.backTraffic !== "green") ||
        (s.readiness && (!Number.isFinite(s.readiness.score) || band(s.readiness.score) === "low"))) continue;
    for (const u of s.exercises) {
      const ex = katalog.get(u.id);
      if (!u.gewichtTipps?.length || u.unit !== "Wdh" || !ex?.weighted || ex.unit !== "Wdh" ||
          notiz(u.note) !== notiz(notizen[ex.id])) continue;
      const modell = eindeutigesModell(ex, ort.equip);
      if ((istGeraeteUebung(ex) && !modell) || u.modell !== modell) continue;
      const arbeit = workSets(u.sets);
      for (const t of ausgefuehrteTipps(u.gewichtTipps, u.sets)) {
        const folge = arbeit[t.satz - 1];
        if (!reserve(folge.rir) || (Number(folge.reps) < t.min && Number(folge.rir) > 1)) continue;
        daten.push({ datum, ex, t, erreicht: Number(folge.rir) > 0 && Number(folge.reps) >= t.min });
      }
    }
  }
  return daten.sort((a, b) => b.datum - a.datum);
}

/** Zwei zuletzt misslungene Erhöhungen an verschiedenen Tagen reichen, um
 * denselben Sprung unter ähnlichen Bedingungen vorerst nicht zu empfehlen. */
export function steigerungVertagen(ex: Exercise, sets: SetEntry[], i: number, auf: number, v: SatzVergleich) {
  if (!v.ort) return false;
  const bis = tag(new Date(v.jetzt ?? Date.now())) - 1;
  const daten = ergebnisse(v.log, new Map([[ex.id, ex]]), v.ort, { [ex.id]: v.hinweis }, bis);
  const nr = workSets(sets.slice(0, i + 1)).length + 1;
  const tage = new Set<number>();
  for (const { datum, erreicht, t } of daten) {
    if (t.satz !== nr || t.auf !== auf || t.von !== Number(sets[i].weight) ||
        t.min !== ex.repLow || t.max !== ex.repHigh || (t.reserve ?? 0) < 3 ||
        Math.abs(t.wdh - Number(sets[i].reps)) > 2) continue;
    if (erreicht) return false;
    tage.add(datum);
    if (tage.size >= 2) return true;
  }
  return false;
}

export function gewichtsBilanzen(log: readonly LoggedSession[], lib: readonly Exercise[],
  ort: GymProfile | null, notizen: Record<string, string>, jetzt = Date.now()) {
  if (!ort) return [];
  const daten = ergebnisse(log, new Map(lib.map(e => [e.id, e])), ort, notizen, tag(new Date(jetzt)));
  const gruppen = new Map<string, { key: string; name: string; t: GewichtsTipp; tage: number[]; erfolge: number }>();
  for (const { datum, ex, t, erreicht } of daten) {
    const key = [ex.id, t.satz, t.von, t.auf, t.min, t.max].join("/");
    const gruppe = gruppen.get(key) ?? { key, name: ex.name, t, tage: [] as number[], erfolge: 0 };
    if (gruppe.tage.includes(datum)) continue;
    gruppe.tage.push(datum);
    if (erreicht) gruppe.erfolge++;
    gruppen.set(key, gruppe);
  }
  return [...gruppen.values()];
}
