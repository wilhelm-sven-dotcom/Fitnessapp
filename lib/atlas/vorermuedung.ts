import type { ActiveSessionState } from "@/lib/active-session";
import { stufeRunter } from "@/lib/progression";
import { fmtGewicht } from "@/lib/format";
import { isFilled } from "@/lib/stats";
import type { Exercise, Muscle, SetEntry } from "@/lib/types";
import { muscleOf, MUSCLE_LABEL } from "@/lib/volume";

export interface Vorermuedung {
  muskel: Muscle;
  name: string;
  quelle: string;
  /** Tatsächliche Arbeitssätze mit Beteiligung des Muskels, ohne die Zielübung. */
  saetze: number;
  /** Nur dann eine freiwillige Erleichterung am Zielgerät anbieten. */
  deutlich: boolean;
  text: string;
  grund: string;
}

const wdh = (s: SetEntry) => Number(s.reps);
const hart = (s: SetEntry) => s.rir === 0 || s.rir === 1 || (s.intensity ?? 0) >= 4;

/** Die Planposition ist keine Uhr. Nur protokollierte Sätze zählen, auch
 * nach einem Tausch oder „Belegt“. Bei alten Einträgen ohne Zeitstempel
 * bleibt die protokollierte Satzreihenfolge innerhalb der Übung maßgeblich. */
function arbeit(ex: Exercise, sets: SetEntry[], bis?: number) {
  const reihe = sets.filter(s => !s.warmup);
  const voll = reihe.filter(isFilled);
  if (voll.some((s, i) => s !== reihe[i] || !Number.isInteger(wdh(s)) || wdh(s) < 1 ||
      wdh(s) > (ex.unit === "Sek" ? 600 : 100) ||
      !Number.isFinite(Number(s.weight)) || Number(s.weight) < 0 ||
      (ex.weighted && ex.unit === "Wdh" && !Number(s.weight)) ||
      (s.rir != null && (!Number.isInteger(s.rir) || s.rir < 0 || s.rir > 4)) ||
      (s.intensity != null && (!Number.isInteger(s.intensity) || s.intensity < 1 || s.intensity > 5)) ||
      (s.erfasstAm != null && (!Number.isFinite(s.erfasstAm) || s.erfasstAm <= 0)))) return [];
  const fertig = voll.filter(s => bis == null || s.erfasstAm == null || s.erfasstAm <= bis);
  if (fertig.every(s => s.erfasstAm != null))
    fertig.sort((a, b) => a.erfasstAm! - b.erfasstAm!);
  return fertig;
}

function vergleichbar(a: SetEntry, b: SetEntry) {
  if (Number(a.weight) !== Number(b.weight)) return false;
  const pause = b.pauseDavorSek;
  // Eine auffallend kurze Pause kann den Rückgang eigenständig erklären.
  return pause == null || (Number.isFinite(pause) && pause >= 60 &&
    (a.pauseDavorSek == null || pause >= a.pauseDavorSek * 0.75));
}

/** Vorsichtige Trainingsregel, kein Nachweis lokaler Erschöpfung. Nur der
 * jüngste ununterbrochene Abschnitt derselben Übung ist vergleichbar.
 * Ohne Angabe der Reserve braucht es zwei Rückgänge in Folge. */
function rueckgang(sets: SetEntry[]) {
  const ende = sets.at(-1);
  if (!ende || (ende.rir ?? 0) > 1 || wdh(ende) > 30) return;
  let von: number | undefined;
  for (let i = sets.length - 2; i >= 0; i--) {
    const start = sets[i], danach = sets[i + 1];
    if (!vergleichbar(start, danach) || wdh(start) < wdh(danach) || wdh(start) > 30) break;
    if (ende.rir == null && wdh(start) === wdh(danach)) break;
    const verlust = wdh(start) - wdh(ende);
    if (verlust < 2 || verlust < wdh(start) * 0.2) continue;
    if (ende.rir == null && (sets.length - i < 3 || verlust < 3)) continue;
    if (start.rir != null && ende.rir != null && verlust + start.rir - ende.rir < 2) continue;
    von = wdh(start);
  }
  if (von != null) return { von, auf: wdh(ende), kg: Number(ende.weight) };
}

function geeignet(st: ActiveSessionState, itemId: string, ex: Exercise) {
  return st.phase === "exercise" && !st.session.completedAt &&
    (!st.session.variant || st.session.variant === "normal") &&
    !st.session.supersatz?.includes(itemId) && (!st.backTraffic || st.backTraffic === "green") &&
    ex.pattern !== "cardio" && ex.unit !== "Min" && ex.id !== "assisted_chin" && ex.id !== "assisted_dip";
}

/** Unmittelbare Rückmeldung zum letzten Satz derselben Übung. */
export function eigenerAbfall(
  st: ActiveSessionState, itemId: string, byId: ReadonlyMap<string, Exercise>,
): string | undefined {
  const item = st.session.items.find(it => it.id === itemId);
  const ex = item && byId.get(item.exerciseId);
  if (!ex || ex.unit !== "Wdh" || !geeignet(st, itemId, ex)) return;
  const fall = rueckgang(arbeit(ex, st.entries[itemId] ?? []));
  if (!fall) return;
  const name = MUSCLE_LABEL[muscleOf(ex).primary];
  return `${name} · ${fall.von} auf ${fall.auf} Wdh. Das kann auf Ermüdung hindeuten.`;
}

/** Vor jedem Hinweis neu aus den korrigierbaren Einträgen berechnen.
 * Die Last wird nur innerhalb einer Übung verglichen, nie von einer
 * Station auf eine andere übertragen. */
export function vorermuedung(
  st: ActiveSessionState, itemId: string, byId: ReadonlyMap<string, Exercise>,
): Vorermuedung | undefined {
  const { session, entries } = st;
  const item = session.items.find(it => it.id === itemId);
  const ziel = item && byId.get(item.exerciseId);
  if (!item || !ziel || !geeignet(st, item.id, ziel)) return;

  const hier = arbeit(ziel, entries[item.id] ?? []);
  if (!hier.length && entries[item.id]?.some(s => !s.warmup && isFilled(s))) return;
  const jetzt = hier.at(-1);
  // Ein müheloser Satz an der neuen Station spricht gegen eine weitere
  // Entlastung. Nach Lastwechsel oder kurzer Pause keine Ursache nahelegen.
  if (jetzt && ((jetzt.rir ?? 0) >= 3 || (jetzt.intensity ?? 5) <= 2 ||
      (hier.length >= 2 && !vergleichbar(hier[hier.length - 2], jetzt)))) return;
  const muskeln = muscleOf(ziel);
  const quellen = session.items.flatMap(it => {
    const ex = byId.get(it.exerciseId);
    if (!ex || ex.id === ziel.id || !geeignet(st, it.id, ex)) return [];
    const sets = arbeit(ex, entries[it.id] ?? [], jetzt?.erfasstAm);
    if (!sets.length) return [];
    return [{ ex, ...muscleOf(ex), n: sets.length, hart: sets.filter(hart).length,
      bewertung: sets.some(s => s.rir != null || s.intensity != null),
      abfall: ex.unit === "Wdh" ? rueckgang(sets) : undefined }];
  });

  for (const muskel of [muskeln.primary, muskeln.secondary]) {
    if (!muskel || (st.backSafe && muskel === "back")) continue;
    const haupt = muskel === muskeln.primary;
    const passend = quellen.filter(q => {
      // Rückenstrecken und Zugbewegungen teilen nur den groben Sammelbegriff.
      if (muskel === "back" && (q.ex.pattern === "hinge") !== (ziel.pattern === "hinge")) return false;
      return q.primary === muskel || (haupt && q.secondary === muskel);
    });
    let last = 0, schwer = 0, saetze = 0;
    for (const q of passend) {
      const faktor = q.primary === muskel ? 1 : 0.5;
      last += q.n * faktor;
      schwer += q.hart * faktor;
      saetze += q.n;
    }
    const direkt = passend.find(q => q.primary === muskel && q.abfall);
    const signal = direkt ?? passend.find(q => q.abfall);
    // Mit einem reinen Volumensignal vorsichtiger umgehen als bei
    // messbarem Abfall. Nebenrollen zählen wie in der Wochenbilanz halb.
    const viel = last >= 4 && schwer >= 2;
    const unbewertet = last >= 6 && !passend.some(q => q.bewertung);
    if (!signal && !viel && !unbewertet) continue;
    const quelle = signal ?? passend.sort((a, b) => b.hart - a.hart || b.n - a.n)[0];
    const deutlich = haupt && (!!direkt || (viel && last >= 6 && passend.some(q => q.primary === muskel)));
    const name = MUSCLE_LABEL[muskel];
    const kurz = quelle.ex.name.replace(/ \(Maschine\)$/, "");
    const fall = quelle.abfall;
    const beleg = fall ? `${kurz} · ${fall.von} → ${fall.auf} Wdh.` : `${saetze} Sätze, u. a. ${kurz}.`;
    const knapp = jetzt && (wdh(jetzt) < item.repLow || hart(jetzt));
    const hinweis = ziel.unit === "Sek" ? "Eine kürzere Haltezeit kann jetzt normal sein." :
      knapp ? "Weniger Wiederholungen können hier normal sein." : "Weniger Wiederholungen wären jetzt normal.";
    const lastText = fall && fall.kg > 0 ? ` bei ${fmtGewicht(fall.kg)} kg` : "";
    const detail = fall ? `Bei „${kurz}“ ging es${lastText} von ${fall.von} auf ${fall.auf} Wiederholungen zurück. ` : "";
    const rolle = haupt && quelle.primary === muskel ? "" : "Eine der Übungen beansprucht den Muskel nur unterstützend. ";
    return {
      muskel, name, quelle: quelle.ex.name, saetze, deutlich,
      text: `${beleg} ${hinweis}`,
      grund: `${name} · Schon ${saetze} Arbeitssätze heute. ${detail}${rolle}Vorermüdung ist möglich. Achte auf saubere Technik und lass etwas Reserve.`,
    };
  }
}

/** Eine freiwillige Stufe weniger am ZIELGERÄT. Nie Aufwärmsätze,
 * individuelle Lastfolgen, bereits eingetragene Sätze oder Pausen ändern. */
export function leichtererStart(st: ActiveSessionState, ex: Exercise, stufe: number) {
  const item = st.session.items[st.currentIndex];
  if (!item || ex.id !== item.exerciseId || !ex.weighted || ex.unit !== "Wdh" ||
      !geeignet(st, item.id, ex) || st.rest || st.backSafe || !Number.isFinite(stufe) || stufe <= 0) return;
  const key = ["vorermuedung", item.id, ex.id, item.modell].join("/");
  if (st.belastungGeprueft?.includes(key)) return;
  const sets = st.entries[item.id] ?? [];
  const arbeit = sets.filter(s => !s.warmup);
  const kg = Number(arbeit[0]?.weight);
  if (!Number.isFinite(kg) || kg <= stufe || arbeit.some(s => s.reps || Number(s.weight) !== kg)) return;
  const ziel = stufeRunter(kg, stufe);
  if (ziel >= kg || sets.some(s => s.warmup && Number(s.weight) >= ziel)) return;
  const neu = sets.map(s => s.warmup ? s : { ...s, weight: String(ziel) });
  return {
    kg: ziel,
    stand: {
      ...st, entries: { ...st.entries, [item.id]: neu },
      belastungGeprueft: [...(st.belastungGeprueft ?? []), key],
    },
  };
}
