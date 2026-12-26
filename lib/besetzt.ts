import {
  firstOpenWorkSet,
  nextOpenItemIndex,
  partnerIndex,
  vollePause,
  type ActiveSessionState,
} from "@/lib/active-session";
import { schontMuskeln } from "@/lib/erholung";
import { geraetVon } from "@/lib/geraete";
import { modelleImPlan } from "@/lib/life-fitness";
import { isFilled } from "@/lib/stats";
import { aktiverSupersatz } from "@/lib/supersaetze";
import type { EquipKey, Exercise, ModellKey, Muscle } from "@/lib/types";
import { muscleOf } from "@/lib/volume";

/** Maßgeblich ist die in der Übung angezeigte Station. Kombigeräte haben
 * mehrere Funktionen, die verschiedenen Züge einer Anlage eigene Modelle. */
export function station(ex: Exercise, equip: readonly EquipKey[], modell?: ModellKey) {
  return (
    modelleImPlan(ex, equip, modell)[0]?.key ??
    geraetVon(ex) ??
    ex.req.find((k) => ["bench", "pullup", "rings", "box", "machine"].includes(k))
  );
}

export interface Verschiebung {
  stand: ActiveSessionState;
  spaeter: Exercise;
  jetzt: Exercise[];
  getrennt: boolean;
  erneut: boolean;
  aufwaermen: boolean;
}

/** Die Pausenuhr gehört weiter zum letzten Satz. „Belegt“ bezieht sich
 * dagegen auf die nächste Station, auch nach einem manuellen Wechsel. */
export function stationNachPause(st: ActiveSessionState, byId: Map<string, Exercise>): string | undefined {
  const { rest, session, entries } = st;
  const aktuell = session.items[st.currentIndex];
  if (!rest || !aktuell || st.phase !== "exercise" || session.completedAt || session.variant === "exam")
    return;
  const von = session.items.findIndex(it => it.id === rest.itemId);
  const satz = entries[rest.itemId]?.[rest.setIdx];
  if (von < 0 || !satz || satz.warmup || !isFilled(satz)) return;
  if (aktuell.id !== rest.itemId && firstOpenWorkSet(entries[aktuell.id]) >= 0) return aktuell.id;
  const partner = partnerIndex(st, rest.itemId, byId);
  if (partner != null) return session.items[partner].id;
  if (firstOpenWorkSet(entries[rest.itemId]) >= 0) return rest.itemId;
  const danach = nextOpenItemIndex(st, von, byId);
  return danach == null ? undefined : session.items[danach].id;
}

/** Erst die unmittelbar bevorstehende Station verschieben, dann dieselbe
 * Pause wieder zuordnen. Beim Auflösen eines Paars zählt die seit dem Satz
 * verstrichene Zeit zur vollen Pause. */
export function besetztInPause(
  st: ActiveSessionState,
  platz: string,
  byId: Map<string, Exercise>,
  equip: readonly EquipKey[],
  schonen: readonly Muscle[] = [],
): Verschiebung | null {
  if (!st.rest || stationNachPause(st, byId) !== platz) return null;
  const currentIndex = st.session.items.findIndex(it => it.id === platz);
  const v = besetzt({ ...st, currentIndex, rest: undefined }, platz, byId, equip, schonen);
  if (!v) return null;
  const rest = v.getrennt ? vollePause(st, byId).rest : st.rest;
  return { ...v, stand: { ...v.stand, rest } };
}

/** Nur vorhandene Plätze vorziehen. Die Satzlisten mitsamt Gewichten,
 * RIR und Aufwärmsätzen bleiben an denselben IDs. Weder der Tagesvorschlag
 * noch die dauerhafte Ausstattung werden geändert. */
export function besetzt(
  st: ActiveSessionState,
  platz: string,
  byId: Map<string, Exercise>,
  equip: readonly EquipKey[],
  schonen: readonly Muscle[] = [],
): Verschiebung | null {
  const { session, entries } = st;
  const { items } = session;
  const aktuell = items[st.currentIndex];
  if (
    !aktuell ||
    st.phase !== "exercise" ||
    st.rest ||
    session.variant === "exam" ||
    session.completedAt
  )
    return null;
  const paar = aktiverSupersatz(session, byId);
  const getrennt = !!paar?.includes(platz);
  // Bei der gemeinsamen Vorbereitung kann A oder B belegt sein.
  const vorbereiten = getrennt && paar?.includes(aktuell.id) && !st.supersatzBereit &&
    paar.every(id => !entries[id]?.some(s => !s.warmup && s.reps));
  if (aktuell.id !== platz && !vorbereiten) return null;
  const index = items.findIndex((it) => it.id === platz);
  const spaeter = index < 0 ? undefined : byId.get(items[index].exerciseId);
  if (!spaeter || firstOpenWorkSet(entries[platz]) < 0) return null;
  const belegt = station(spaeter, equip, items[index].modell);
  if (!belegt) return null;

  const wartend = new Set(st.zurueckgestellt);
  const { primary, secondary } = muscleOf(spaeter);
  const muskeln = secondary ? [primary, secondary] : [primary];
  let best:
    | {
        ids: string[];
        start: string;
        rang: number;
        jetzt: Exercise[];
        erneut: boolean;
        aufwaermen: boolean;
      }
    | undefined;
  for (let schritt = 1; schritt < items.length; schritt++) {
    const it = items[(index + schritt) % items.length];
    if (it.id === platz || firstOpenWorkSet(entries[it.id]) < 0) continue;
    // Ein anderes Paar nur gemeinsam bewegen. Das Paar mit der belegten
    // Station wird nach Rückfrage getrennt und einzeln fortgesetzt.
    const ids = !getrennt && paar?.includes(it.id) ? paar : [it.id];
    const offen = items.filter((t) => ids.includes(t.id) && firstOpenWorkSet(entries[t.id]) >= 0);
    const jetzt: Exercise[] = [];
    let aufwaermen = false;
    for (const t of offen) {
      const ex = byId.get(t.exerciseId);
      if (!ex || station(ex, equip, t.modell) === belegt || !schontMuskeln(ex, schonen)) break;
      jetzt.push(ex);
      // Eine vorgezogene Übung hatte u.U. noch keine eigenen Aufwärmsätze.
      if (ex.weighted && entries[t.id].every((s) => !s.warmup && !s.reps)) aufwaermen = true;
    }
    if (jetzt.length !== offen.length) continue;
    // Beim Aufwärmen möglichst mit der anderen Seite des Paars beginnen.
    // Sonst eine bisher nicht zurückgestellte Station, Kraft vor Ausdauer,
    // möglichst andere Muskulatur. Bei Gleichstand zählt die Planfolge.
    const erneut = offen.some((t) => wartend.has(t.id));
    const rang =
      (erneut ? 4 : 0) +
      (vorbereiten && paar?.includes(it.id) ? -1 : 0) +
      (jetzt.some((e) => e.pattern === "cardio") ? 2 : 0) +
      (jetzt.some((e) => !schontMuskeln(e, muskeln)) ? 1 : 0);
    if (!best || rang < best.rang)
      best = { ids, start: offen[0].id, rang, jetzt, erneut, aufwaermen };
    if (rang <= 0 && !vorbereiten) break;
  }
  if (!best) return null;
  const { ids, start, jetzt, erneut, aufwaermen } = best;
  const davor = items.filter((t) => ids.includes(t.id));
  const neu = items.filter((t) => !ids.includes(t.id));
  neu.splice(
    neu.findIndex((t) => t.id === platz),
    0,
    ...davor,
  );
  wartend.add(platz);
  return {
    stand: {
      ...st,
      session: { ...session, items: neu, supersatz: getrennt ? undefined : session.supersatz },
      supersatzBereit: getrennt ? undefined : st.supersatzBereit,
      pauseGemessen: undefined,
      currentIndex: neu.findIndex((t) => t.id === start),
      zurueckgestellt: neu.filter((t) => wartend.has(t.id)).map((t) => t.id),
    },
    spaeter,
    jetzt,
    getrennt,
    erneut,
    aufwaermen,
  };
}
