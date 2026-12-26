import type { ActiveSessionState } from "@/lib/active-session";
import { addItem, removeItem } from "@/lib/session-model";
import { geschonteMuskeln } from "@/lib/tagesplan";
import type { Exercise, Muscle, SetEntry } from "@/lib/types";

export const LAUFBAND = "block_c_lauf";
export type LaufEntwurf = NonNullable<ActiveSessionState["laufbandEntwurf"]>;

export function laufText(set: SetEntry) {
  const km = set.streckeM && set.streckeM > 0 ? (set.streckeM / 1000).toLocaleString("de-DE") : "";
  return set.reps + " Min" + (km ? " · " + km + " km" : "");
}

export function laufWerte(entwurf: LaufEntwurf): SetEntry | undefined {
  const { minuten, km, start } = entwurf;
  if (start != null || !/^\d{1,3}$/.test(minuten) || Number(minuten) < 1) return;
  const satz: SetEntry = { weight: "", reps: String(Number(minuten)) };
  if (km.trim()) {
    if (!/^\d{1,3}([.,]\d{1,3})?$/.test(km)) return;
    const meter = Math.round(Number(km.replace(",", ".")) * 1000);
    if (!Number.isSafeInteger(meter) || meter < 1) return;
    satz.streckeM = meter;
  }
  return satz;
}

/** Im selben Protokoll wie die Kraftübungen. Ein geplanter oder bereits
 * eingetragener Lauf wird aktualisiert, nie ein zweites Mal angelegt. */
export function abschlussLauf(
  st: ActiveSessionState, ex: Exercise, entwurf: LaufEntwurf | null, ortId: string | undefined,
  geschont: readonly Muscle[],
): ActiveSessionState {
  if (st.phase !== "finish" || st.session.completedAt || ex.id !== LAUFBAND ||
      ex.pattern !== "cardio" || st.laufbandEntwurf?.start != null) return st;
  const alt = st.session.items.find(it => it.exerciseId === LAUFBAND);
  const neu = { ...st, entries: { ...st.entries } };
  delete neu.laufbandEntwurf;
  if (!entwurf) {
    if (!alt || !st.entries[alt.id]?.[0]?.reps) return st;
    if (st.session.items.length === 1) {
      neu.entries[alt.id] = [{ weight: "", reps: "" }];
    } else {
      const vorher = st.session.items[st.currentIndex];
      neu.session = removeItem(st.session, alt.id);
      delete neu.entries[alt.id];
      const index = neu.session.items.findIndex(it => it.id === vorher?.id);
      neu.currentIndex = index < 0 ? neu.session.items.length - 1 : index;
      neu.zurueckgestellt = st.zurueckgestellt?.filter(id => id !== alt.id);
    }
    return neu;
  }
  const eintrag = laufWerte(entwurf);
  if (!eintrag) return st;
  const plan = alt ? st.session : addItem(st.session, ex);
  const platz = plan.items.find(it => it.exerciseId === LAUFBAND);
  if (!platz) return st;
  const muskeln = geschonteMuskeln(ex, geschont);
  neu.session = {
    ...plan, edited: true,
    items: plan.items.map(it => it !== platz ? it : {
      ...it,
      ...(ortId && { einmalig: { id: ex.id, ortId } }),
      ...(muskeln.length > 0 && { trotzSchonung: { id: ex.id, muskeln } }),
    }),
  };
  neu.entries[platz.id] = [eintrag];
  neu.zurueckgestellt = st.zurueckgestellt?.filter(id => id !== platz.id);
  return neu;
}
