import { eindeutigerPlan } from "@/lib/varianten";
import { passtZumStudio } from "@/lib/lf-uebernahme";
import type { EffectiveProfile } from "@/lib/athlete";
import { aufwaermPlan } from "@/lib/aufwaermsaetze";
import { istHantelUebung } from "@/lib/exercises";
import { ENTLASTUNG_LAST, deloadAktiv } from "@/lib/periodization";
import { pauseStufe, presc, warmupSets, type PauseStufe } from "@/lib/progression";
import { NEUTRAL_SCALE, band, saetzeNachTagesform, scaleFor, type ReadinessScale } from "@/lib/readiness";
import { startWeight } from "@/lib/start-weight";
import { MAX_ARBEITSSAETZE, passeZeitAn, resolveDailySession, setItemSets, type DailySession, type PlannedExercise } from "@/lib/session-model";
import { estimateSessionMin, restSecFor } from "@/lib/session-time";
import { aktiverSupersatz, ordneSupersatz, SUPERSATZ_BUDGET_MIN, WECHSEL_SEK } from "@/lib/supersaetze";
import { KEYS, storage } from "@/lib/storage";
import type {
  AppSettings,
  Exercise,
  GewichtsTipp,
  GymProfile,
  LastPerf,
  ModellKey,
  Readiness,
  SetEntry,
  StabiEintrag,
  TrafficLight,
} from "@/lib/types";

/**
 * Zustand der LAUFENDEN Einheit. Lebt bewusst außerhalb des Providers:
 * gerätelokal persistiert (KEYS.active, nie Cloud) und bei jedem Commit
 * geschrieben — ein Reload oder Browser-Crash mitten im Training kostet
 * keinen einzigen Satz. Geloggte Sätze hängen an der Item-Instanz-Id.
 */
export interface ActiveSessionState {
  session: DailySession;
  /** Satz-Protokoll je Item-Instanz-Id (nicht Übungs-Id!). */
  entries: Record<string, SetEntry[]>;
  /** Explizit übernommene Vorschläge je Item, erst mit dem Folgesatz auswertbar. */
  gewichtTipps?: Record<string, GewichtsTipp[]>;
  currentIndex: number;
  phase: "warmup" | "exercise" | "finish";
  startedAt: string;
  readiness?: Readiness;
  /** Beim Start eingefrorene Rücken-Schonung. */
  backSafe: boolean;
  /** Das Aufwärmen des Paars wurde gemeinsam bestätigt. */
  supersatzBereit?: boolean;
  /** Bis zum nächsten Eintrag an der Station. Nur im laufenden Training. */
  zurueckgestellt?: string[];
  backTraffic?: TrafficLight | null;
  rueckenStabi?: StabiEintrag[];
  laufbandEntwurf?: { minuten: string; zielMin?: string; km: string; start: number | null; sek: number };
  vorZusatz?: Record<string, number>;
  belastungGeprueft?: string[];
  note?: string;
  /** Laufende Satzpause — gehört zum Live-Stand, damit sie ein Neuladen
   *  übersteht. */
  rest?: RestState;
  /** Nur im aktiven Training. Erst ein passender Folgesatz bestätigt die Messung. */
  pauseGemessen?: { itemId: string; setIdx: number; bis: number; sek: number; atlas?: SetEntry["pauseAtlas"] };
  schemaVersion: 1;
}

/**
 * Satzpause als ENDZEIT statt als Zähler: die Restzeit ergibt sich aus der
 * Uhr. Ein heruntergezählter Zähler blieb stehen, sobald das iPhone gesperrt
 * oder die App im Hintergrund war (Timer schlafen dort).
 */
export interface RestState {
  itemId: string;
  setIdx: number;
  /** Ende der Pause, Epoch-Millisekunden. */
  endsAt: number;
  /** Geplante Länge in Sekunden (für „von 1:30“ und den Balken). */
  total: number;
  /** Für die Messung getrennt führen, da ±15 s das Ende verschieben kann. */
  beginn?: number;
  anpassung?: { plus: 15 | 30; tage: number; bestaetigt?: boolean };
  manuell?: boolean;
}

/** Eine Pause, die länger als das vorbei ist, zeigt nach dem Neuladen niemand
 *  mehr an. */
const REST_STALE_MS = 5 * 60 * 1000;

function gueltigePause(r: unknown, paar?: DailySession["supersatz"]): RestState | undefined {
  if (!r || typeof r !== "object") return undefined;
  const x = r as Partial<RestState>;
  if (
    typeof x.itemId !== "string" ||
    !Number.isFinite(x.setIdx) ||
    !Number.isFinite(x.endsAt) ||
    !Number.isFinite(x.total)
  )
    return undefined;
  // Im Supersatz wartet nach Ablauf der Wechsel zur Partnerübung. Auch bei
  // längerer Bildschirmsperre bleibt er bis zur Bestätigung erreichbar.
  if (Date.now() - (x.endsAt as number) > REST_STALE_MS && !(Array.isArray(paar) && paar.includes(x.itemId))) return undefined;
  const pause: RestState = { itemId: x.itemId, setIdx: x.setIdx as number, endsAt: x.endsAt as number, total: x.total as number };
  if (Number.isFinite(x.beginn)) pause.beginn = x.beginn;
  if (x.manuell === true) pause.manuell = true;
  const a = x.anpassung;
  if (a && (a.plus === 15 || a.plus === 30) && Number.isInteger(a.tage) && a.tage >= 6)
    pause.anpassung = a;
  return pause;
}

/** Länger unterbrochen als das ist keine Pause mehr, sondern ein Abbruch. */
export const RESUME_WINDOW_MS = 6 * 60 * 60 * 1000;

/** Steht in der Einheit schon ein eingetragener Arbeitssatz? */
export function hatEingetrageneSaetze(s: Pick<ActiveSessionState, "entries">): boolean {
  return Object.values(s.entries ?? {}).some(
    (saetze) =>
      Array.isArray(saetze) && saetze.some((x) => !x.warmup && x.reps !== "" && x.reps != null),
  );
}

/** Begann die Einheit vor mehr als sechs Stunden? */
export function istLiegengeblieben(startedAt: string, now = Date.now()): boolean {
  const alter = now - new Date(startedAt).getTime();
  return !Number.isFinite(alter) || alter > RESUME_WINDOW_MS;
}

/**
 * Liest den gespeicherten Live-Stand. `alt`: die Einheit begann vor mehr als
 * sechs Stunden. So eine Einheit wird nicht mehr still fortgesetzt — aber
 * auch nicht mehr still gelöscht, wenn schon Sätze drinstehen (früher waren
 * die dann weg). Die Heute-Seite fragt: speichern oder verwerfen.
 */
async function leseAktiv(): Promise<{ state: ActiveSessionState; alt: boolean } | null> {
  const raw = await storage.getJSON<ActiveSessionState | null>(KEYS.active, null);
  if (!raw || raw.schemaVersion !== 1) return null;
  if (
    !raw.session ||
    !Array.isArray(raw.session.items) ||
    raw.session.items.length === 0 ||
    typeof raw.entries !== "object" ||
    raw.entries === null
  )
    return null;
  const alt = istLiegengeblieben(raw.startedAt);
  if (alt && (!hatEingetrageneSaetze(raw) || !Number.isFinite(new Date(raw.startedAt).getTime()))) {
    // Nichts eingetragen: da geht nichts verloren.
    void storage.remove(KEYS.active);
    return null;
  }
  const { rest: gespeichertePause, zurueckgestellt, ...ohnePause } = raw;
  const spaeter = Array.isArray(zurueckgestellt)
    ? raw.session.items.filter(it => zurueckgestellt.includes(it.id)).map(it => it.id)
    : [];
  const rest = alt ? undefined : gueltigePause(gespeichertePause, raw.session.supersatz);
  return {
    alt,
    state: {
      ...ohnePause,
      ...(spaeter.length ? { zurueckgestellt: spaeter } : {}),
      ...(rest ? { rest } : {}),
      currentIndex: Math.max(
        0,
        Math.min(raw.session.items.length - 1, raw.currentIndex ?? 0),
      ),
      phase:
        raw.phase === "warmup" || raw.phase === "finish" ? raw.phase : "exercise",
    },
  };
}

/** Heute und der direkte Aufruf von /workout verwenden dieselbe Entscheidung.
 * Offene Sätze aus einem früheren Modus zuerst zum Speichern anbieten. */
export async function ladeTrainingsstand(studio?: GymProfile | null, disabled: string[] = []) {
  const g = await leseAktiv();
  if (!g) return { laufend: null, offen: null };
  if (g.alt || (studio && !passtZumStudio(g.state.session, studio, disabled))) {
    return { laufend: null, offen: hatEingetrageneSaetze(g.state) ? g.state : null };
  }
  return { laufend: g.state, offen: null };
}

/** Pause ab jetzt um `sek` verlängern bzw. (negativ) kürzen. Eine abgelaufene
 *  Pause startet bei „+“ neu ab jetzt; gekürzt wird nie unter jetzt. */
export function shiftRest(r: RestState, sek: number, now = Date.now()): RestState {
  // Ab manueller Korrektur stimmt die Begründung der vorgeschlagenen Zeit nicht mehr.
  const uhr = { ...r, manuell: true };
  delete uhr.anpassung;
  if (sek >= 0) {
    return { ...uhr, endsAt: Math.max(now, r.endsAt) + sek * 1000, total: r.total + sek };
  }
  return {
    ...uhr,
    endsAt: Math.max(now, r.endsAt + sek * 1000),
    total: Math.max(15, r.total + sek),
  };
}

/** Restsekunden einer Pause (aufgerundet, nie negativ). */
export function restLeft(endsAt: number, now = Date.now()): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

export function persistActiveState(s: ActiveSessionState): Promise<boolean> {
  return storage.setJSONLocal(KEYS.active, s);
}

export function clearActiveState(): Promise<void> {
  return storage.remove(KEYS.active);
}

/** Eine Entlastungswoche geht vor der Tagesform: ein Satz weniger und
 *  höchstens `ENTLASTUNG_LAST` der Last. */
export function withDeload(base: ReadinessScale, deloadActive: boolean): ReadinessScale {
  return deloadActive
    ? { setDelta: -1, loadMult: Math.min(base.loadMult, ENTLASTUNG_LAST), cap: true }
    : base;
}

/** Skalierung beim Einheiten-Start: Tagesform (Check-in) + laufender Deload. */
export function startScale(
  settings: AppSettings,
  readiness: Readiness | undefined | null,
): ReadinessScale {
  return withDeload(
    settings.autoregOn && readiness ? scaleFor(band(readiness.score)) : NEUTRAL_SCALE,
    deloadAktiv(settings),
  );
}

/** Nur Gewichtsübungen anpassen. Ein einzelner Satz bleibt auch bei
 *  Entlastung ein Satz. Die Prüfung bringt ihre eigene Rampe mit. */
export function applySetDelta(
  session: DailySession,
  allLib: Exercise[],
  scale: ReadinessScale,
): DailySession {
  if (scale.setDelta === 0 || session.variant === "exam") return session;
  const byId = new Map(allLib.map((e) => [e.id, e]));
  return {
    ...session,
    items: session.items.map((it) => {
      const ex = byId.get(it.exerciseId);
      if (!ex?.weighted) return it;
      const sets = saetzeNachTagesform(it.sets, scale);
      return sets === it.sets ? it : { ...it, sets };
    }),
  };
}

/** Vor dem Start und beim Start dieselben Sätze anzeigen. Nur Extras aus
 *  guter Tagesform kürzen, wenn sie nicht mehr ins Zeitfenster passen. */
export function planZumStart(
  basis: DailySession,
  allLib: Exercise[],
  has: (k: string) => boolean,
  scale: ReadinessScale,
  budgetMin: number,
  backSafe: boolean,
  supersatzErlaubt = true,
): DailySession {
  // Dieselbe Erholungssperre gilt für zusätzliche Sätze, schwere
  // Prüfungsrampen und Supersätze. Eine Reduktion bleibt wirksam.
  const schonen = backSafe || !supersatzErlaubt || scale.cap || scale.loadMult < 1;
  if (schonen && scale.setDelta > 0) scale = { ...scale, setDelta: 0 };
  if (schonen && basis.variant === "exam") {
    basis = {
      ...basis, variant: "normal", name: "Krafttraining", focus: "Technik",
      briefing: "Den Krafttest verschieben wir. Trainiere heute kontrolliert mit Reserve.",
      items: basis.items.map(it => ({ ...it, why: "Heute ohne schweren Testsatz.", intro: "" })),
    };
  }
  const erlaubt = supersatzErlaubt && budgetMin > 0 && budgetMin <= SUPERSATZ_BUDGET_MIN &&
    !backSafe && !scale.cap && scale.loadMult >= 1;
  basis = ordneSupersatz(eindeutigerPlan(basis), allLib, erlaubt);
  const session = applySetDelta(basis, allLib, scale);
  if (scale.setDelta <= 0 || basis.edited || basis.variant === "reset" || basis.variant === "exam")
    return session;
  const vorher = estimateSessionMin(resolveDailySession(basis, allLib, has));
  const angepasst = passeZeitAn(session, allLib, has, Math.max(budgetMin, vorher), {
    protectCore: backSafe,
    nurKuerzen: true,
  });
  return ordneSupersatz(angepasst, allLib, erlaubt);
}

interface Gewichtsstufen {
  weightStep?: number;
  hantelStep?: number;
}

/** Die Stufe gehört zur jeweiligen Übung, auch nach einem Tausch oder
 * beim Wechsel von der Maschine zur Hantel in der Pausenvorschau. */
export function stufeFuerUebung(ex: Exercise, { weightStep, hantelStep }: Gewichtsstufen): number {
  if (hantelStep != null && Number.isFinite(hantelStep) && hantelStep > 0 && istHantelUebung(ex))
    return hantelStep;
  return weightStep != null && Number.isFinite(weightStep) && weightStep > 0 ? weightStep : 2.5;
}

export interface PrefillOpts extends Gewichtsstufen {
  allLib: Exercise[];
  lastPerf: (id: string, modell?: ModellKey) => LastPerf | null;
  daysAgo: number | null;
  scale: ReadinessScale;
  variant?: DailySession["variant"];
  /** Athleten-Profil für die Startgewichts-Schätzung ohne Historie. */
  profile?: EffectiveProfile;
}

/** Normale Vorbelegung: Aufwärmsätze (nur wenn `aufwaermen`) + leere
 *  Arbeitssätze mit Gewichtsvorschlag. */
function initSetsFor(
  ex: Exercise,
  sets: number,
  o: PrefillOpts,
  aufwaermen: boolean,
): SetEntry[] {
  const p = prescForItem(ex, { ...o, pause: pauseStufe(o.daysAgo) });
  const working: SetEntry[] = Array.from({ length: sets }, () => ({
    weight: p.w,
    reps: "",
  }));
  const warm =
    aufwaermen && ex.weighted && p.w && Number(p.w) > 0
      ? warmupSets(Number(p.w), stufeFuerUebung(ex, o))
      : [];
  return [...warm, ...working];
}

/** „Die Prüfung": aufsteigende Rampe 5 → 4 → 3 zum schweren Test-Satz,
 *  ausgehend von der letzten Leistung. Ohne belastbare Historie (oder ohne
 *  Gewicht) fällt die Übung auf den normalen Plan zurück. */
function examSetsFor(ex: Exercise, sets: number, o: PrefillOpts): SetEntry[] {
  const lp = o.lastPerf(ex.id);
  const best = lp
    ? Math.max(
        0,
        ...lp.sets
          .filter((s) => !s.warmup && s.reps !== "" && s.weight !== "")
          .map((s) => Number(s.weight) || 0),
      )
    : 0;
  if (!ex.weighted || !isFinite(best) || best <= 0) return initSetsFor(ex, sets, o, true);
  const step = stufeFuerUebung(ex, o);
  // Strikt aufsteigend, Rundung darf die Stufen nicht kollabieren lassen;
  // der Test-Satz liegt einen Schritt ÜBER der letzten Bestleistung.
  const base = Math.max(step, Math.round(best / step) * step);
  const w5 = Math.max(step, Math.round((base * 0.85) / step) * step);
  const w4 = Math.max(w5 + step, Math.round((base * 0.95) / step) * step);
  const w3 = Math.max(w4 + step, base + step);
  const working: SetEntry[] = [
    { weight: String(w5), reps: "" },
    { weight: String(w4), reps: "" },
    { weight: String(w3), reps: "" },
  ];
  return [...warmupSets(w5, step), ...working];
}

/** Vorbelegung für EIN Item (auch beim Tausch/Hinzufügen mitten in der
 *  Einheit). `aufwaermen`: bekommt die Übung Aufwärmsätze? Das entscheidet die
 *  Reihenfolge der Einheit (`aufwaermPlan`) — nur die erste gewichtete Übung
 *  je Muskel. Die Prüfung bringt ihre eigene Rampe mit. */
export function prefillFor(
  item: PlannedExercise,
  ex: Exercise,
  o: PrefillOpts,
  aufwaermen = true,
): SetEntry[] {
  if (ex.pattern === "cardio") return [{ weight: "", reps: "" }];
  const geplant = itemExercise(ex, item);
  if (item.trotzSchonung) o = { ...o, scale: { ...o.scale, cap: true } };
  if (item.modell) {
    const { lastPerf } = o;
    o = { ...o, lastPerf: id => lastPerf(id, item.modell) };
  }
  return o.variant === "exam"
    ? examSetsFor(geplant, item.sets, o)
    : initSetsFor(geplant, item.sets, o, aufwaermen);
}

/** Aufwärmsatz-Plan einer Einheit, je Item in Reihenfolge. */
function aufwaermenJeItem(session: DailySession, byId: Map<string, Exercise>): boolean[] {
  return aufwaermPlan(session.items.map((it) => byId.get(it.exerciseId)));
}

/** Komplette Vorbelegung beim Einheiten-Start, je Item-Instanz-Id. */
export function prefillEntries(
  session: DailySession,
  o: PrefillOpts,
): Record<string, SetEntry[]> {
  const byId = new Map(o.allLib.map((e) => [e.id, e]));
  const warm = aufwaermenJeItem(session, byId);
  const out: Record<string, SetEntry[]> = {};
  session.items.forEach((it, i) => {
    const ex = byId.get(it.exerciseId);
    if (ex) out[it.id] = prefillFor(it, ex, { ...o, variant: session.variant }, warm[i]);
  });
  return out;
}

const filledSet = (s: SetEntry) => s.reps !== "" && s.reps != null;

/** Wenn der Nutzer selbst die Last ändert oder einen Satz entfernt, gilt
 * eine frühere Übernahme für dieses Satzpaar nicht mehr. */
export function ohneGewichtsTipp(st: ActiveSessionState, id: string, index: number): ActiveSessionState {
  const tipps = st.gewichtTipps?.[id];
  if (!Array.isArray(tipps) || st.entries[id]?.[index]?.warmup) return st;
  const nr = workSetNo(st.entries[id] ?? [], index);
  const behalten = tipps.filter(t => t && t.satz !== nr && t.satz !== nr + 1);
  if (behalten.length === tipps.length) return st;
  const gewichtTipps = { ...st.gewichtTipps };
  if (behalten.length) gewichtTipps[id] = behalten;
  else delete gewichtTipps[id];
  return { ...st, gewichtTipps };
}

/** Eine Berichtigung ist kein neuer Satz. Beim Entfernen wird der Platz
 * wieder frei und die benachbarte Pausenmessung ist nicht mehr belastbar. */
export function korrigiereSatz(
  st: ActiveSessionState, id: string, index: number, eintrag: SetEntry | null,
): ActiveSessionState {
  const alt = st.entries[id]?.[index];
  if (!alt || !filledSet(alt) || st.phase !== "exercise") return st;
  if (!eintrag || Number(eintrag.weight) !== Number(alt.weight)) st = ohneGewichtsTipp(st, id, index);
  const reihe = st.entries[id].slice();
  const neu = { ...st, entries: { ...st.entries, [id]: reihe } };
  if (eintrag) {
    reihe[index] = alt.erfasstAm ? { ...eintrag, erfasstAm: alt.erfasstAm } : eintrag;
    return neu;
  }
  reihe[index] = { weight: "", reps: "", ...(alt.warmup ? { warmup: true } : {}) };
  if (alt.warmup) return neu;
  if (reihe[index + 1]?.pauseDavorSek != null) {
    reihe[index + 1] = { ...reihe[index + 1] };
    delete reihe[index + 1].pauseDavorSek;
    delete reihe[index + 1].pauseAtlas;
  }
  if (st.rest?.itemId === id && st.rest.setIdx === index) delete neu.rest;
  if (st.pauseGemessen?.itemId === id && st.pauseGemessen.setIdx === index + 1)
    delete neu.pauseGemessen;
  return neu;
}

/** Gewichts-Kaskade: ein eingetragenes Gewicht zieht unberührte Folgesätze mit
 *  (reps noch offen, Gewicht leer oder noch auf dem alten Wert dieses Satzes).
 *  Warmup-Sätze bleiben unangetastet. Pure — gibt ein NEUES Array zurück. */
export function cascadeWeight(sets: SetEntry[], i: number, val: string): SetEntry[] {
  const arr = sets.map((s) => ({ ...s }));
  const before = arr[i]?.weight;
  arr[i] = { ...arr[i], weight: val };
  if (val !== "") {
    for (let j = i + 1; j < arr.length; j++) {
      const s = arr[j];
      if (s.warmup) continue;
      const open = s.reps === "" || s.reps == null;
      const untouched = s.weight === "" || s.weight == null || s.weight === before;
      if (open && untouched) arr[j] = { ...s, weight: val };
    }
  }
  return arr;
}

/**
 * Entries nach einem Session-Edit abgleichen: bestehende Items behalten ihr
 * Protokoll. Ein Übungswechsel bekommt eine frische Vorbelegung. Geänderte
 * Satz-Zahlen ergänzen/trimmen nur OFFENE Sätze, neue Items werden vorbelegt,
 * entfernte fallen weg.
 */
export function reconcileEntries(
  prev: Record<string, SetEntry[]>,
  prevSession: DailySession,
  next: DailySession,
  o: PrefillOpts,
): Record<string, SetEntry[]> {
  const byId = new Map(o.allLib.map((e) => [e.id, e]));
  const prevItems = new Map(prevSession.items.map((it) => [it.id, it]));
  const aufwaermen = aufwaermenJeItem(next, byId);
  const out: Record<string, SetEntry[]> = {};
  for (const [idx, item] of next.items.entries()) {
    const ex = byId.get(item.exerciseId);
    if (!ex) continue;
    const opts: PrefillOpts = { ...o, variant: next.variant };
    const old = prev[item.id];
    const was = prevItems.get(item.id);
    if (!old || !was || was.exerciseId !== item.exerciseId || was.modell !== item.modell) {
      // Der Editor sperrt einen Wechsel nach dem ersten Arbeitssatz. Auch
      // bei einem direkten Aufruf nie Gewichte einer fremden Übung übertragen.
      out[item.id] = prefillFor(item, ex, opts, aufwaermen[idx]);
      continue;
    }
    const warm = old.filter((s) => s.warmup);
    const work = old.filter((s) => !s.warmup);
    if (ex.pattern !== "cardio" && work.length < item.sets) {
      const w = work.length ? work[work.length - 1].weight : "";
      const extra: SetEntry[] = Array.from(
        { length: item.sets - work.length },
        () => ({ weight: w, reps: "" }),
      );
      out[item.id] = [...warm, ...work, ...extra];
    } else if (ex.pattern !== "cardio" && work.length > item.sets) {
      const keep = [...work];
      for (let i = keep.length - 1; i >= 0 && keep.length > item.sets; i--) {
        if (!filledSet(keep[i])) keep.splice(i, 1);
      }
      out[item.id] = [...warm, ...keep];
    } else {
      out[item.id] = old;
    }
  }
  return out;
}

/** Erledigt-Status eines Items (Kraft: alle Arbeitssätze voll; Cardio: Haken). */
export function itemDone(ex: Exercise, sets: SetEntry[] | undefined): boolean {
  const arr = sets ?? [];
  if (ex.pattern === "cardio") return !!arr[0] && filledSet(arr[0]);
  const work = arr.filter((s) => !s.warmup);
  return work.length > 0 && work.every(filledSet);
}

/** Ein freiwilliger Folgesatz gehört nur zur eben abgeschlossenen Übung.
 *  Bei einem Sprung während der Pause darf er nie an der falschen Station landen. */
export function kannSatzErgaenzen(st: ActiveSessionState, itemId: string, ex: Exercise): boolean {
  const item = st.session.items[st.currentIndex];
  if (st.phase !== "exercise" || st.session.variant === "exam" || ex.pattern === "cardio" ||
      item?.id !== itemId || item.exerciseId !== ex.id || (st.rest && st.rest.itemId !== itemId)) return false;
  const sets = st.entries[itemId];
  return item.sets < MAX_ARBEITSSAETZE && itemDone(ex, sets) &&
    sets.filter((s) => !s.warmup).length === item.sets;
}

/** Die Direktaktion kürzt nur am Ende der aktuellen Übung. Eine Lücke vor
 * bereits protokollierten Sätzen darf deren Nummer und Pausenzuordnung nicht verschieben. */
export function satzWeniger(st: ActiveSessionState, itemId: string, ex: Exercise): DailySession | undefined {
  const item = st.session.items[st.currentIndex];
  if (st.phase !== "exercise" || st.session.completedAt || st.session.variant === "exam" ||
      ex.pattern === "cardio" || item?.id !== itemId || item.exerciseId !== ex.id ||
      (st.rest && st.rest.itemId !== itemId) || item.sets <= 1 || item.sets > MAX_ARBEITSSAETZE) return;
  const arbeit = st.entries[itemId]?.filter(s => !s.warmup);
  if (arbeit?.length !== item.sets || filledSet(arbeit[arbeit.length - 1])) return;
  return setItemSets(st.session, itemId, item.sets - 1);
}

/** Ein später neu angelegter Satz darf weder einen alten Gewichtstipp
 * noch die Pausenmessung des entfernten Platzes erben. Die Uhr läuft weiter. */
export function bereinigeSatzfolge(st: ActiveSessionState, next: DailySession): ActiveSessionState {
  if (!st.gewichtTipps && !st.pauseGemessen) return st;
  const neu = { ...st };
  const tipps = { ...st.gewichtTipps };
  const plaetze = new Map(next.items.map(it => [it.id, it]));
  for (const alt of st.session.items) {
    const it = plaetze.get(alt.id);
    const grenze = it && it.exerciseId === alt.exerciseId && it.modell === alt.modell ? it.sets : 0;
    if (grenze >= alt.sets) continue;
    const altTipps = tipps[alt.id];
    const behalten = Array.isArray(altTipps) ? altTipps.filter(t => t && t.satz <= grenze) : [];
    if (behalten?.length) tipps[alt.id] = behalten;
    else delete tipps[alt.id];
    if (neu.pauseGemessen?.itemId === alt.id &&
        workSetNo(st.entries[alt.id] ?? [], neu.pauseGemessen.setIdx) > grenze)
      delete neu.pauseGemessen;
  }
  if (Object.keys(tipps).length) neu.gewichtTipps = tipps;
  else delete neu.gewichtTipps;
  return neu;
}

/** Index des ersten offenen Arbeitssatzes (−1: alle eingetragen) — dieselbe
 *  Regel, nach der die Bühne den aktiven Satz wählt. */
export function firstOpenWorkSet(sets: SetEntry[] | undefined): number {
  return (sets ?? []).findIndex((s) => !s.warmup && !filledSet(s));
}

/** Laufende Nummer eines Arbeitssatzes (Aufwärmsätze zählen nicht mit). */
export function workSetNo(sets: SetEntry[], idx: number): number {
  return sets.slice(0, idx + 1).filter((s) => !s.warmup).length;
}

type Stand = Pick<ActiveSessionState, "session" | "entries">;

/** Reihenfolge A1 – B1 – A2 – B2. Sobald nur noch eine Seite offen ist,
 *  gelten wieder die normalen Satzpausen und die normale Navigation. */
export function partnerIndex(st: Stand, itemId: string, byId: Map<string, Exercise>): number | null {
  const paar = aktiverSupersatz(st.session, byId);
  if (!paar?.includes(itemId)) return null;
  const partner = paar[0] === itemId ? paar[1] : paar[0];
  if (firstOpenWorkSet(st.entries[partner]) === -1) return null;
  return st.session.items.findIndex(it => it.id === partner);
}

export function satzpauseSek(
  st: Stand,
  itemId: string,
  ex: Exercise,
  byId: Map<string, Exercise>,
): number {
  return st.session.supersatz?.[0] === itemId && partnerIndex(st, itemId, byId) != null
    ? WECHSEL_SEK
    : restSecFor(ex);
}

/** Erst nach der Bewertung wechseln. Ein manueller Sprung hat Vorrang. */
export function nachPause(st: ActiveSessionState, byId: Map<string, Exercise>): ActiveSessionState {
  const id = st.session.items[st.currentIndex]?.id;
  const set = st.rest && st.entries[id]?.[st.rest.setIdx];
  const partner = id && st.rest?.itemId === id && set && filledSet(set)
    ? partnerIndex(st, id, byId)
    : null;
  return { ...st, rest: undefined, currentIndex: partner ?? st.currentIndex };
}

/** Bei Abbruch während der Wechselzeit oder einem Satz am Limit die
 *  reguläre Pause anbieten. Die bereits verstrichene Zeit zählt mit. */
export function vollePause(st: ActiveSessionState, byId: Map<string, Exercise>): ActiveSessionState {
  const { rest } = st;
  if (!rest || st.session.supersatz?.[0] !== rest.itemId) return st;
  const item = st.session.items.find(it => it.id === rest.itemId);
  const ex = item && byId.get(item.exerciseId);
  if (!ex) return st;
  const extra = restSecFor(ex) - rest.total;
  if (extra <= 0) return st;
  return { ...st, rest: { ...rest, total: rest.total + extra, endsAt: rest.endsAt + extra * 1000 } };
}

/** Nächstes noch offenes Item nach `from` (zyklisch, `from` selbst zuletzt) —
 *  wohin „Weiter“ springt; null, wenn alles erledigt ist. */
export function nextOpenItemIndex(
  st: Pick<ActiveSessionState, "session" | "entries" | "rest">,
  from: number,
  byId: Map<string, Exercise>,
): number | null {
  const its = st.session.items;
  const id = its[from]?.id;
  // Während einer Pause geht es zum Partner. Wer vor einem Satz freiwillig
  // weiterblättert, kann auch hinter B zu den übrigen Übungen springen.
  if (id && (st.rest?.itemId === id || firstOpenWorkSet(st.entries[id]) < 0)) {
    const partner = partnerIndex(st, id, byId);
    if (partner != null) return partner;
  }
  for (let off = 1; off <= its.length; off++) {
    const i = (from + off) % its.length;
    const ex = byId.get(its[i].exerciseId);
    if (ex && !itemDone(ex, st.entries[its[i].id])) return i;
  }
  return null;
}

/** Übung mit den Plan-Werten des Items (Sätze, Wiederholungsbereich). */
export function itemExercise(base: Exercise, item: PlannedExercise): Exercise {
  return { ...base, sets: item.sets, repLow: item.repLow, repHigh: item.repHigh };
}

export interface PrescCtx extends Gewichtsstufen {
  lastPerf: (id: string, modell?: ModellKey) => LastPerf | null;
  profile?: EffectiveProfile;
  /** Einstieg nach einer Trainingslücke (ab 14 Tagen ruhig, ab 28 leichter). */
  pause?: PauseStufe;
  scale: ReadinessScale;
}

/** Vorschlag für ein Item — dieselbe Rechnung wie die Bühne (ohne Historie
 *  liefert die Startgewichts-Schätzung den Anker). `ex` = `itemExercise(…)`. */
export function prescForItem(ex: Exercise, ctx: PrescCtx, lp = ctx.lastPerf(ex.id)) {
  const step = stufeFuerUebung(ex, ctx);
  const startW =
    lp || !ex.weighted || !ctx.profile
      ? undefined
      : startWeight(ex, ctx.profile, { step })?.w;
  return presc(ex, lp, {
    pause: ctx.pause,
    loadMult: ctx.scale.loadMult,
    cap: ctx.scale.cap,
    step,
    startW,
  });
}

/** Was nach der laufenden Pause kommt — fürs Pausen-Dock. */
export type NextSetPreview =
  | {
      kind: "satz";
      /** Gleiche Übung wie der eben eingetragene Satz? */
      gleich: boolean;
      /** Nach der Pause direkt zum anderen Teil des Supersatzes. */
      wechsel?: boolean;
      exName: string;
      setNo: number;
      /** Gewicht als Eingabe-String („22.5“), leer ohne Gewicht. */
      weight: string;
      reps: string;
      timed: boolean;
    }
  | { kind: "cardio"; exName: string; minLow: number; minHigh: number }
  | { kind: "abschluss" };

/**
 * Nächster Satz nach einem Eintrag in `itemId`: offener Satz derselben Übung
 * (Gewicht aus dem Protokoll, Wdh aus dem Vorschlag), sonst der erste offene
 * Arbeitssatz der nächsten offenen Übung, Cardio in Minuten, sonst Abschluss.
 */
export function nextSetPreview(
  st: Pick<ActiveSessionState, "session" | "entries">,
  itemId: string,
  byId: Map<string, Exercise>,
  ctx: PrescCtx,
): NextSetPreview {
  const its = st.session.items;
  const from = its.findIndex((it) => it.id === itemId);
  if (from < 0) return { kind: "abschluss" };
  const preview = (idx: number, gleich: boolean): NextSetPreview | null => {
    const it = its[idx];
    const base = byId.get(it.exerciseId);
    if (!base) return null;
    const ex = itemExercise(base, it);
    if (ex.pattern === "cardio")
      return { kind: "cardio", exName: ex.name, minLow: ex.repLow, minHigh: ex.repHigh };
    const sets = st.entries[it.id] ?? [];
    const k = firstOpenWorkSet(sets);
    if (k < 0) return null;
    const p = prescForItem(ex, it.trotzSchonung ? { ...ctx, scale: { ...ctx.scale, cap: true } } : ctx,
      ctx.lastPerf(ex.id, it.modell));
    return {
      kind: "satz",
      gleich,
      exName: ex.name,
      setNo: workSetNo(sets, k),
      weight: sets[k].weight ?? "",
      reps: p.r || String(ex.repHigh),
      timed: ex.unit === "Sek",
    };
  };
  const partner = partnerIndex(st, itemId, byId);
  if (partner != null) {
    const ziel = preview(partner, false);
    if (ziel?.kind === "satz") return { ...ziel, wechsel: true };
  }
  const same = preview(from, true);
  if (same) return same;
  const n = nextOpenItemIndex(st, from, byId);
  return (n != null && preview(n, false)) || { kind: "abschluss" };
}

/** Erledigte Arbeitssätze über die ganze Einheit. */
export function doneWorkSets(entries: Record<string, SetEntry[]>): number {
  return Object.values(entries)
    .flat()
    .filter((s) => !s.warmup && filledSet(s)).length;
}
