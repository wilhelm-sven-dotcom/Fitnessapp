import type { ActiveSessionState, RestState } from "@/lib/active-session";
import { istGeraeteUebung } from "@/lib/exercises";
import { eindeutigesModell } from "@/lib/life-fitness";
import { band } from "@/lib/readiness";
import { restSecFor } from "@/lib/session-time";
import { isFilled, workSets } from "@/lib/stats";
import type { Exercise, GymProfile, LoggedSession, Readiness, SetEntry } from "@/lib/types";
import { TAG_MS } from "@/lib/zeit";

type Stand = ActiveSessionState;
type Plus = NonNullable<RestState["anpassung"]>;

/** Eine Pause ist nur zwischen aufeinanderfolgenden Arbeitssätzen messbar.
 *  Kein Wechsel zur Partnerübung und kein nachträgliches Auffüllen einer Lücke. */
function folgesatz(st: Stand, id: string, i: number) {
  const reihe = st.entries[id] ?? [];
  return (
    st.phase === "exercise" &&
    st.session.items[st.currentIndex]?.id === id &&
    !st.session.supersatz?.includes(id) &&
    reihe[i] &&
    !reihe[i].warmup &&
    isFilled(reihe[i]) &&
    reihe[i + 1] &&
    !reihe[i + 1].warmup &&
    !isFilled(reihe[i + 1]) &&
    reihe.every((s, j) => s.warmup || (j <= i ? isFilled(s) : !isFilled(s)))
  );
}

/** Der Nutzer beendet die Pause ausdrücklich. Der Countdown allein ist kein
 *  Nachweis der wirklichen Dauer. Nach längerer Unterbrechung nichts schätzen. */
export function pauseBestaetigt(st: Stand, jetzt = Date.now()): Stand {
  const r = st.rest;
  if (!r?.beginn || !folgesatz(st, r.itemId, r.setIdx)) return st;
  const sek = Math.round((jetzt - r.beginn) / 1000);
  if (!Number.isInteger(sek) || sek < 1 || sek > 300) return st;
  // Nur eine unverändert und annähernd eingehaltene Empfehlung zuordnen.
  const atlas = r.anpassung && !r.manuell && Math.abs(sek - r.total) <= 5
    ? { basis: r.total - r.anpassung.plus, plus: r.anpassung.plus }
    : undefined;
  return { ...st, pauseGemessen: { itemId: r.itemId, setIdx: r.setIdx + 1, bis: jetzt, sek, ...(atlas && { atlas }) } };
}

/** Beim Wegspringen darf die Uhr sichtbar bleiben. Eine Rückkehr zum Gerät
 *  belegt aber keine durchgehende Erholung mehr. */
export function ohnePausenmessung(st: Stand): Stand {
  if (!st.pauseGemessen && st.rest?.beginn == null) return st;
  const neu = { ...st };
  delete neu.pauseGemessen;
  if (neu.rest) {
    neu.rest = { ...neu.rest };
    delete neu.rest.beginn;
    delete neu.rest.anpassung;
  }
  return neu;
}

/** Nach „Pause beenden“ braucht auch der Satz selbst Zeit. Bei einer direkten
 *  Korrektur oder einer langen Unterbrechung diese Folge nicht auswerten. */
export function starteSatzpause(
  st: Stand,
  itemId: string,
  setIdx: number,
  standard: number,
  anpassung?: Plus,
  jetzt = Date.now(),
): Stand {
  const { pauseGemessen: m, ...neu } = st;
  const reihe = st.entries[itemId];
  if (
    m &&
    m.itemId === itemId &&
    m.setIdx === setIdx &&
    setIdx > 0 &&
    reihe?.[setIdx - 1] &&
    isFilled(reihe[setIdx - 1]) &&
    !reihe[setIdx - 1].warmup &&
    !st.session.supersatz?.includes(itemId) &&
    Number.isInteger(m.sek) &&
    m.sek >= 1 &&
    m.sek <= 300 &&
    jetzt - m.bis >= 8_000 &&
    jetzt - m.bis <= 120_000
  ) {
    const saetze = reihe.slice();
    saetze[setIdx] = { ...saetze[setIdx], pauseDavorSek: m.sek, ...(m.atlas && { pauseAtlas: m.atlas }) };
    neu.entries = { ...neu.entries, [itemId]: saetze };
  }
  const plus = folgesatz(st, itemId, setIdx) ? anpassung : undefined;
  // Auch nach dem letzten Satz kann während der Pause noch ein freiwilliger
  // Folgesatz dazukommen. Erst pauseBestaetigt prüft, ob die Reihenfolge passt.
  const messen = reihe[setIdx] && !reihe[setIdx].warmup && isFilled(reihe[setIdx]) &&
    !st.session.supersatz?.includes(itemId) && st.session.items[st.currentIndex]?.id === itemId;
  const total = standard + (plus?.plus ?? 0);
  neu.rest = {
    itemId,
    setIdx,
    total,
    endsAt: jetzt + total * 1000,
    ...(messen ? { beginn: jetzt } : {}),
    ...(plus ? { anpassung: plus } : {}),
  };
  return neu;
}

interface Messung {
  atlas?: Plus["plus"];
  tag: number;
  tagesform?: ReturnType<typeof band>;
  sek: number;
  gewicht: number;
  vorher: number;
  reserve: number;
  danach: number;
  reserveDanach: number;
}

const tag = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / TAG_MS;
const notiz = (s?: string) => (typeof s === "string" ? s.trim().toLowerCase() : "");
const wdh = (s: SetEntry) => {
  const n = Number(s.reps);
  return Number.isInteger(n) && n >= 3 && n <= 30 ? n : 0;
};
const reserve = (n?: number): n is number => n === 1 || n === 2 || n === 3;

/** Beobachtete Zusammenhänge, keine kausale Prognose. Wir vergleichen nur
 *  dieselbe Satzposition und Last in derselben Übung am selben Ort. Bei
 *  Maschinen muss auch das Modell eindeutig übereinstimmen. Fehlende Angaben
 *  (z. B. aus alten Protokollen) bleiben unbekannt. */
export function lernePause(
  log: readonly LoggedSession[],
  ex: Exercise,
  ort: GymProfile | null,
  hinweis: string | undefined,
  saetze: SetEntry[],
  i: number,
  jetzt = Date.now(),
  form?: Readiness,
): Plus | undefined {
  const satz = saetze[i];
  const last = Number(satz?.weight);
  if (
    !ort ||
    !ex.weighted ||
    ex.unit !== "Wdh" ||
    !satz ||
    satz.warmup ||
    !wdh(satz) ||
    !Number.isFinite(last) ||
    last <= 0 ||
    (satz.rir != null && !reserve(satz.rir)) ||
    !saetze[i + 1] ||
    isFilled(saetze[i + 1]) ||
    Number(saetze[i + 1].weight) !== last
  )
    return;
  const position = workSets(saetze.slice(0, i)).length;
  const basis = restSecFor(ex);
  const alle = messungen(log, ex, ort, hinweis, position, satz, form, tag(new Date(jetzt)) - 1);
  const bilanz = auswertung(alle, basis);
  if (bilanz) {
    if (bilanz.status === "Standard") return;
    return {
      plus: bilanz.plus, tage: alle.length,
      ...(bilanz.status === "Übernommen" && { bestaetigt: true }),
    };
  }
  // Für den ersten Test ausschließlich die selbst gewählten Pausen vergleichen.
  const paare = vergleiche(alle, basis, false);
  const erfolge = paare.filter(p => p.besser);
  const kurzTage = paare.map(p => p.k.tag);
  const langTage = paare.map(p => p.l.tag);
  // Wenn alle langen Pausen nach allen kurzen lagen, könnte ein allgemeiner
  // Leistungszuwachs den Unterschied erklären.
  if (
    paare.length < 3 || erfolge.length / paare.length < 0.75 ||
    Math.min(...langTage) > Math.max(...kurzTage) ||
    Math.min(...kurzTage) > Math.max(...langTage)
  ) return;
  return { plus: erfolge.every(p => p.l.sek - basis >= 30) ? 30 : 15, tage: paare.length * 2 };
}

function messungen(
  log: readonly LoggedSession[], ex: Exercise, ort: GymProfile, hinweis: string | undefined,
  position: number, satz: SetEntry, form: Readiness | undefined, bis: number,
): Messung[] {
  const modell = eindeutigesModell(ex, ort.equip);
  if (istGeraeteUebung(ex) && !modell) return [];
  const last = Number(satz.weight);
  if (!Number.isFinite(last) || last <= 0 || !wdh(satz)) return [];
  const basis = restSecFor(ex);
  const tage = new Map<number, Messung>();
  for (const einheit of log) {
    if (
      einheit.ortId !== ort.id ||
      einheit.isDeload ||
      einheit.isExam ||
      einheit.isBackReset ||
      (einheit.backTraffic && einheit.backTraffic !== "green") ||
      (einheit.readiness && (!Number.isFinite(einheit.readiness.score) || band(einheit.readiness.score) === "low")) ||
      (form && (!einheit.readiness || band(einheit.readiness.score) !== band(form.score)))
    )
      continue;
    const datum = tag(new Date(einheit.date));
    if (!Number.isFinite(datum) || datum > bis || bis - datum >= 120 || tage.has(datum))
      continue;
    const u = einheit.exercises?.find((e) => e.id === ex.id);
    if (!u || u.unit !== "Wdh" || u.modell !== modell || notiz(u.note) !== notiz(hinweis)) continue;
    const arbeit = workSets(u.sets);
    const a = arbeit[position];
    const b = arbeit[position + 1];
    const sek = b?.pauseDavorSek;
    const ziel = b?.pauseAtlas;
    if (
      !a ||
      !b ||
      !wdh(a) ||
      !wdh(b) ||
      !reserve(a.rir) ||
      (!reserve(b.rir) && !(ziel && b.rir === 0)) ||
      !sek ||
      !Number.isInteger(sek) ||
      sek < basis - 8 ||
      sek > basis + 60 ||
      (ziel != null
        ? ziel.basis !== basis || (ziel.plus !== 15 && ziel.plus !== 30) || Math.abs(sek - basis - ziel.plus) > 5
        : sek > basis + 8 && sek < basis + 15)
    )
      continue;
    const gewicht = Number(a.weight);
    if (
      !Number.isFinite(gewicht) ||
      gewicht !== Number(b.weight) ||
      Math.abs(gewicht - last) > last * 0.1 ||
      Math.abs(wdh(a) - wdh(satz)) > 2
    )
      continue;
    tage.set(datum, {
      atlas: ziel?.plus,
      tag: datum,
      tagesform: einheit.readiness && band(einheit.readiness.score),
      sek,
      gewicht,
      vorher: wdh(a),
      reserve: a.rir,
      danach: wdh(b),
      reserveDanach: b.rir,
    });
  }
  return [...tage.values()].sort((a, b) => b.tag - a.tag);
}

/** Pro Vergleichstag nur eine Zuordnung. Jeder Versuch bekommt den zeitlich
 * nächsten passenden Standardtag, maximal vier Wochen entfernt. */
function vergleiche(alle: Messung[], basis: number, atlas: boolean) {
  const kurz = alle.filter((x) => x.sek <= basis + 8);
  const lang = alle.filter((x) => atlas ? x.atlas : !x.atlas && x.sek >= basis + 15);
  const paare = [];
  for (const l of lang) {
    let passend = -1;
    let abstand = 29;
    for (const [j, k] of kurz.entries()) {
      if (
        l.sek - k.sek < 12 ||
        k.gewicht !== l.gewicht ||
        k.tagesform !== l.tagesform ||
        Math.abs(k.vorher - l.vorher) > 1 ||
        k.reserve !== l.reserve ||
        (!atlas && Math.abs(k.reserveDanach - l.reserveDanach) > 1)
      )
        continue;
      const diff = Math.abs(k.tag - l.tag);
      if (diff < abstand) {
        passend = j;
        abstand = diff;
      }
    }
    if (passend < 0) continue;
    const [k] = kurz.splice(passend, 1);
    // Mehr Wiederholungen durch geringere Reserve zählen nicht als Vorteil.
    const delta = l.danach - l.vorher - (k.danach - k.vorher);
    paare.push({ l, k, delta, besser: delta >= 1 && l.reserveDanach >= k.reserveDanach });
  }
  return paare;
}

/** Eine schlechte Folge oder zwei ausbleibende Erfolge beenden die Probe.
 * Die letzten drei Versuche zählen. Ohne frischen Vergleich zum Standard
 * wird wieder mit der normalen Pausendauer trainiert. */
function auswertung(alle: Messung[], basis: number) {
  const letzter = alle.find(m => m.atlas);
  const plus = letzter?.atlas;
  if (!letzter || !plus) return;
  const versuche = alle.filter(m => m.atlas === plus).slice(0, 3);
  const paare = vergleiche(alle.filter(m => !m.atlas || versuche.includes(m)), basis, true);
  const erfolge = paare.filter(p => p.besser).length;
  const stopp = alle.length < 6 || letzter.reserveDanach === 0 || paare[0]?.l !== letzter ||
    paare.some(p => p.delta < 0 || p.l.reserveDanach === 0) || versuche.length - erfolge >= 2;
  const status = stopp ? "Standard" : erfolge >= 2 ? "Übernommen" : "In Prüfung";
  const mittel = (werte: number[]) => werte.reduce((a, b) => a + b, 0) / werte.length;
  const paarMittel = (seite: "k" | "l") => ({
    sek: Math.round(mittel(paare.map(p => p[seite].sek))),
    wdh: mittel(paare.map(p => p[seite].danach)),
  });
  return {
    plus, basis, status, tag: letzter.tag, anzahl: paare.length,
    vergleich: paare.length ? { kurz: paarMittel("k"), lang: paarMittel("l") } : null,
  };
}

/** Aus dem aktuellen Log neu berechnen, damit Berichtigungen, gelöschte
 * Sätze und Gerätewechsel keine veralteten Erfolge stehen lassen. */
export function pausenBilanzen(
  log: readonly LoggedSession[], lib: readonly Exercise[], ort: GymProfile | null,
  notizen: Record<string, string>, jetzt = Date.now(),
) {
  const ergebnisse = [];
  if (!ort) return [];
  const katalog = new Map(lib.map(ex => [ex.id, ex]));
  const heute = tag(new Date(jetzt));
  const gesehen = new Set<string>();
  const neueste = log.filter(s => s.ortId === ort.id && tag(new Date(s.date)) <= heute &&
    tag(new Date(s.date)) > heute - 120).sort((a, b) => b.date.localeCompare(a.date));
  for (const s of neueste) {
    for (const u of s.exercises) {
      const ex = katalog.get(u.id);
      if (!ex?.weighted || ex.unit !== "Wdh" || !u.sets.some(x => x.pauseAtlas)) continue;
      const arbeit = workSets(u.sets);
      for (let i = 1; i < arbeit.length; i++) {
        const key = u.id + "/" + i;
        if (!arbeit[i].pauseAtlas || gesehen.has(key)) continue;
        const daten = messungen(neueste, ex, ort, notizen[u.id], i - 1, arbeit[i - 1], s.readiness, heute);
        const ergebnis = auswertung(daten, restSecFor(ex));
        if (!ergebnis || ergebnis.tag !== tag(new Date(s.date))) continue;
        gesehen.add(key);
        ergebnisse.push({ ...ergebnis, key, name: ex.name, satz: i + 1 });
      }
    }
  }
  return ergebnisse;
}
