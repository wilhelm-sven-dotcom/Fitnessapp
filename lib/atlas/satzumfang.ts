import type { ActiveSessionState } from "@/lib/active-session";
import { schontMuskeln } from "@/lib/erholung";
import { istGeraeteUebung } from "@/lib/exercises";
import { eindeutigesModell } from "@/lib/life-fitness";
import { ortSignatur } from "@/lib/orte";
import { band } from "@/lib/readiness";
import { isFilled, workSets } from "@/lib/stats";
import type { Exercise, GymProfile, LoggedSession, Muscle, SetEntry } from "@/lib/types";
import { muscleOf, MUSCLE_LABEL } from "@/lib/volume";
import { TAG_MS } from "@/lib/zeit";

export interface UmfangKontext {
  log: readonly LoggedSession[];
  ort?: GymProfile | null;
  notizen?: Readonly<Record<string, string>>;
  disabled?: readonly string[];
  schonen?: boolean;
  geschont?: readonly Muscle[];
}

const tag = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / TAG_MS;
const notiz = (s?: string) => typeof s === "string" ? s.trim().replace(/\s+/g, " ").toLowerCase() : "";
const wdh = (s: SetEntry) => Number(s.reps);
const vergleichbar = (s: SetEntry) => Number.isInteger(wdh(s)) && wdh(s) >= 3 && wdh(s) <= 30 &&
  // Sehr kurze tatsächlich gemessene Pausen können den Rückgang erklären.
  (s.pauseDavorSek == null || (Number.isFinite(s.pauseDavorSek) && s.pauseDavorSek >= 60));

function einbruch(start: SetEntry, ende: SetEntry, minimum: number) {
  return wdh(ende) < minimum && wdh(start) - wdh(ende) >= 3 &&
    (ende.rir === 0 || ende.rir === 1);
}

/** Beobachteter Bereich ab Satz 1, keine Schätzung von Muskelwachstum.
 * Einzelsätze unter Ziel sind für sich kein Grund zur Kürzung. Die Arbeit
 * bleibt optional und erst die Bestätigung entfernt den letzten offenen Satz. */
export function persoenlicherUmfang(
  st: ActiveSessionState, byId: ReadonlyMap<string, Exercise>, kontext: UmfangKontext,
) {
  const { session, readiness, rest } = st;
  const { log, ort, notizen, geschont, schonen } = kontext;
  const ziel = session.items[st.currentIndex];
  if (!ort?.id || !ziel || st.phase !== "exercise" || session.completedAt || st.vorZusatz ||
      session.supersatz?.includes(ziel.id) || st.zurueckgestellt?.includes(ziel.id) ||
      (session.variant && session.variant !== "normal") || (rest && rest.itemId !== ziel.id) ||
      (session.ort && (session.ort.id !== ort.id || session.ort.sig !== ortSignatur(ort, kontext.disabled))) ||
      schonen || st.backSafe || (st.backTraffic && st.backTraffic !== "green") ||
      (readiness && (!Number.isFinite(readiness.score) || band(readiness.score) === "low"))) return;
  const key = ["satzumfang", ziel.id, ziel.exerciseId].join("/");
  if (st.belastungGeprueft?.includes(key)) return;
  const ex = byId.get(ziel.exerciseId);
  const { sets: n, repLow, repHigh } = ziel;
  if (!ex?.weighted || kontext.disabled?.includes(ex.id) || ex.pattern === "cardio" || ex.unit !== "Wdh" ||
      !schontMuskeln(ex, geschont) || ex.id === "assisted_chin" || ex.id === "assisted_dip" ||
      n < 3 || repLow < 5 || repHigh > 30 || repHigh < repLow) return;

  const arbeit = workSets(st.entries[ziel.id]);
  const fertig = arbeit.filter(isFilled).length;
  const kg = Number(arbeit[0]?.weight);
  // Ein geändertes Folgegewicht oder eine Lücke ist kein offener Schlusssatz.
  if (arbeit.length !== n || (fertig !== 0 && fertig !== n - 1) || isFilled(arbeit[n - 1]) ||
      !Number.isFinite(kg) || kg <= 0 || arbeit.some(s => Number(s.weight) !== kg)) return;
  const jetzt = arbeit[n - 2];
  const imZiel = (s: SetEntry) => wdh(s) >= repLow && wdh(s) <= repHigh;
  if (fertig && (!arbeit.slice(0, fertig).every(vergleichbar) || !arbeit.slice(0, fertig - 1).every(imZiel) ||
      !einbruch(arbeit[0], jetzt, repLow))) return;

  const modell = ziel.modell ?? eindeutigesModell(ex, ort.equip);
  if (istGeraeteUebung(ex) && !modell) return;
  const heute = tag(new Date(st.startedAt));
  const tage = new Map<number, SetEntry[]>();
  for (const s of log) {
    if (s.ortId !== ort.id || s.isDeload || s.isBackReset || s.isExam || (s.backTraffic && s.backTraffic !== "green") ||
        (s.readiness && (!Number.isFinite(s.readiness.score) || band(s.readiness.score) === "low"))) continue;
    const alter = heute - tag(new Date(s.date));
    if (!Number.isFinite(alter) || alter < 1 || alter > 90 || tage.has(alter)) continue;
    const u = s.exercises?.find(e => e.id === ex.id);
    if (!u || u.unit !== "Wdh" || u.modell !== modell || notiz(u.note) !== notiz(notizen?.[ex.id])) continue;
    const reihe = workSets(u.sets);
    const last = Number(reihe[0]?.weight);
    // Mindestens zwei früher erfolgreiche Sätze. Danach auch frühere
    // Einbrüche mitzählen, sonst wäre der beobachtete Bereich verzerrt.
    if (reihe.length !== n || Math.abs(last - kg) > kg * 0.1 ||
        reihe.some(x => Number(x.weight) !== last || !vergleichbar(x)) ||
        !imZiel(reihe[0]) || !imZiel(reihe[1]) || (fertig && Math.abs(wdh(reihe[0]) - wdh(arbeit[0])) > 2)) continue;
    tage.set(alter, reihe);
  }

  const letzte = [...tage].sort(([a], [b]) => a - b).slice(0, 5);
  if (letzte.length < 3 || letzte[0][0] > 28) return;
  const reihen = letzte.map(([, s]) => s);
  const anzahl = reihen.map(s => {
    const ende = s.findIndex(x => !imZiel(x));
    return ende === -1 ? n : ende;
  });
  const von = Math.min(...anzahl), bis = Math.max(...anzahl);
  const bereich = von === bis ? String(von) : `${von}–${bis}`;
  const typisch = `An ${reihen.length} vergleichbaren Tagen hast du ${bereich} Sätze in Folge im Zielbereich geschafft.`;
  let grund: string;
  if (!fertig) {
    // Vor dem ersten Arbeitssatz nur bei einem wiederkehrenden, noch
    // aktuellen Muster. Ein besserer letzter Versuch spricht dagegen.
    const knapp = reihen.map(s => einbruch(s[0], s[n - 1], repLow));
    const zahl = knapp.filter(Boolean).length;
    if (!knapp[0] || zahl < 3 || zahl < reihen.length * 0.75) return;
    grund = `An ${zahl} davon lag Satz ${n} unter ${repLow} Wdh. und du hattest höchstens eine Wiederholung übrig.`;
  } else {
    // Vor dem Schlusssatz: klar früherer Abfall als sonst plus erschöpfte
    // Reserve oder gemeldeter Muskelkater. Nicht zusätzlich die Last senken.
    const besser = reihen.filter((s, i) => anzahl[i] >= n - 1 && wdh(s[n - 2]) >= wdh(jetzt) + 2).length;
    if (besser < 3 || besser < reihen.length * 0.75 || (jetzt.rir !== 0 && !readiness?.soreness)) return;
    const signal = jetzt.rir === 0 ? "keine Reserve mehr" : "eine Wiederholung Reserve und Muskelkater";
    grund = `Heute hattest du schon in Satz ${fertig} bei ${wdh(jetzt)} Wdh. ${signal}. Du kannst die Übung hier beenden.`;
  }
  return { key, ziel, name: ex.name, muskel: MUSCLE_LABEL[muscleOf(ex).primary],
    n, fertig, hart: jetzt.rir === 0, begruendung: `${typisch} ${grund}` };
}
