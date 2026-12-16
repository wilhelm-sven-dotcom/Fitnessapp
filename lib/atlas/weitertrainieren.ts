import type { ActiveSessionState } from "@/lib/active-session";
import { persoenlicherUmfang, type UmfangKontext } from "@/lib/atlas/satzumfang";
import type { DailySession } from "@/lib/session-model";
import { muskelErholung } from "@/lib/erholung";
import { isFilled, workSets } from "@/lib/stats";
import { muscleOf, MUSCLE_LABEL } from "@/lib/volume";
import type { Exercise, Muscle } from "@/lib/types";

/** Merkt sich je Übung die Satzanzahl vor der ersten spontanen Ergänzung.
 * Tausch und entfernte Extras hinterlassen keine Markierungen. */
export function ursprung(st: ActiveSessionState, neu: DailySession) {
  const basis: Record<string, number> = {};
  for (const it of neu.items) {
    const alt = st.session.items.find(x => x.id === it.id);
    if (alt && alt.exerciseId !== it.exerciseId) continue;
    const anzahl = st.vorZusatz?.[it.id] ?? alt?.sets ?? 0;
    if (it.sets > anzahl) basis[it.id] = anzahl;
  }
  return Object.keys(basis).length ? basis : undefined;
}

/** Nur noch unberührte Übungen vorschlagen, nie Zusatzwunsch, aktuelles
 * Gerät oder Supersatz kürzen. Entscheidung über denselben Umfang merken. */
function nachErgaenzung(st: ActiveSessionState, byId: Map<string, Exercise>) {
  if (!st.vorZusatz || st.session.variant === "exam" || st.phase !== "exercise") return;
  const ziele = new Set<Muscle>();
  const geplant = new Map<Muscle, number>();
  const fertig = new Map<Muscle, number>();
  const hart = new Set<Muscle>();
  for (const it of st.session.items) {
    const ex = byId.get(it.exerciseId);
    if (!ex || ex.pattern === "cardio") continue;
    const s = workSets(st.entries[it.id] ?? []).filter(isFilled);
    const m = muscleOf(ex).primary;
    if (it.sets > st.vorZusatz[it.id]) ziele.add(m);
    geplant.set(m, (geplant.get(m) ?? 0) + it.sets);
    fertig.set(m, (fertig.get(m) ?? 0) + s.length);
    if (s.some(x => x.rir === 0 || x.intensity === 5)) hart.add(m);
  }
  for (const m of ziele) {
    const n = geplant.get(m) ?? 0;
    if (n < 6 && !(hart.has(m) && n >= 4)) continue;
    const ziel = st.session.items.find((it, i) => {
      const ex = byId.get(it.exerciseId);
      return ex && ex.pattern !== "cardio" && muscleOf(ex).primary === m &&
        st.vorZusatz?.[it.id] == null && i !== st.currentIndex && it.sets > 1 &&
        !st.session.supersatz?.includes(it.id) && !workSets(st.entries[it.id] ?? []).some(isFilled);
    });
    if (!ziel) continue;
    const key = [m, ziel.id, ziel.exerciseId, ...st.session.items.filter(it =>
      st.vorZusatz?.[it.id] != null).map(it => it.exerciseId + "-" + it.sets)].join("/");
    if (st.belastungGeprueft?.includes(key)) continue;
    return { key, ziel, name: byId.get(ziel.exerciseId)!.name, muskel: MUSCLE_LABEL[m], n, begruendung: undefined,
      fertig: fertig.get(m) ?? 0, hart: hart.has(m) };
  }
}

/** Die bewusste Ergänzung hat Vorrang. Pro Übung höchstens eine freiwillige
 * Entscheidung und immer über denselben Weg mit Rückgängig-Funktion. */
export function restVorschlag(st: ActiveSessionState, byId: Map<string, Exercise>, kontext?: UmfangKontext) {
  if (st.vorZusatz) return nachErgaenzung(st, byId);
  if (kontext) return persoenlicherUmfang(st, byId, kontext);
}

/** Mit derselben Berechnung wie auf Heute zeigen, welche Muskeln die App
 * bei zeitnaher Rückkehr nach dieser Einheit voraussichtlich schont. */
export function erholungNachTraining(st: ActiveSessionState, allLib: Exercise[], jetzt = new Date()) {
  const byId = new Map(allLib.map(e => [e.id, e]));
  const exercises = st.session.items.flatMap(it => {
    const e = byId.get(it.exerciseId);
    return e ? [{ id: e.id, name: e.name, unit: e.unit, sets: st.entries[it.id] ?? [] }] : [];
  });
  const einheit = { date: st.startedAt, exercises, dayKey: "today", dayName: st.session.name, focus: st.session.focus };
  return muskelErholung([einheit], allLib, [], {}, jetzt).schonen.map(m => MUSCLE_LABEL[m]);
}
