import { PAUSE_RUHIG_AB_TAGEN } from "@/lib/progression";
import { stabiEintraege, STABI } from "@/lib/ruecken-stabi";
import { todayKey } from "@/lib/session-model";
import type { LoggedSession, SessionExercise, StabiEintrag, TrafficLight } from "@/lib/types";

export type MorgenWahl = NonNullable<LoggedSession["rueckenDanach"]>["wert"];

function verschoben(d: Date, tage: number) {
  return todayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() + tage, 12));
}
function tag(s: LoggedSession) {
  const d = new Date(s.date);
  return Number.isFinite(d.getTime()) ? todayKey(d) : "";
}
function trainiert(e: SessionExercise) {
  return (e?.unit === "Wdh" || e?.unit === "Sek") && Array.isArray(e.sets) &&
    e.sets.some(x => x && !x.warmup && Number.isFinite(Number(x.reps)) && Number(x.reps) > 0);
}
function kraft(s: LoggedSession) {
  return Array.isArray(s.exercises) && s.exercises.some(trainiert);
}
const beschwerden = (wert?: MorgenWahl) => wert === "red" || wert === "yellow";

// Bei abweichenden Daten aus zwei Geräten gilt bis zur Korrektur für
// alle Auswertungen dieselbe vorsichtige Wahl, unabhängig von der Reihenfolge.
const PRIORITAET: MorgenWahl[] = ["red", "yellow", "green", "ausgelassen"];
function antwort(einheiten: LoggedSession[]): MorgenWahl | undefined {
  const werte = einheiten.map(s => {
    const a = s.rueckenDanach;
    return a?.tag === verschoben(new Date(s.date), 1) ? a.wert : undefined;
  });
  return PRIORITAET.find(w => werte.includes(w));
}

function gruppiere(log: LoggedSession[], ab: string, bis: string) {
  const tage = new Map<string, LoggedSession[]>();
  for (const s of log) {
    const d = tag(s);
    if (!d || d < ab || d > bis || !kraft(s)) continue;
    const einheiten = tage.get(d) ?? [];
    einheiten.push(s);
    tage.set(d, einheiten);
  }
  return tage;
}

/** Der Folgetag ist ein lokaler Kalendertag, auch nach Sommerzeitwechsel.
 * Zwei Trainings am selben Tag ergeben genau eine Befindlichkeitsangabe. */
export function morgenCheck(log: LoggedSession[], ref = new Date()) {
  const gestern = verschoben(ref, -1);
  const einheiten = log.filter(s => tag(s) === gestern && kraft(s));
  if (!einheiten.length) return null;
  const wert = antwort(einheiten);
  // Nach dem heutigen Krafttraining ist die Zuordnung zum Vortag unklar.
  if (!wert && log.some(s => tag(s) === todayKey(ref) && kraft(s))) return null;
  return { gestern, wert, schonen: beschwerden(wert) };
}

export function beantworteMorgen(log: LoggedSession[], gestern: string, wert: MorgenWahl, ref = new Date()) {
  const angebot = morgenCheck(log, ref);
  if (!angebot || gestern !== angebot.gestern || !PRIORITAET.includes(wert)) return null;
  return log.map(s => tag(s) === gestern && kraft(s)
    ? { ...s, rueckenDanach: { tag: todayKey(ref), wert } } : s);
}

export function rueckenBilanz(log: LoggedSession[], ref = new Date()) {
  const bis = todayKey(ref);
  const tage = gruppiere(log, verschoben(ref, -84), bis);
  const beobachtet: { wert: TrafficLight; uebungen: Set<string>; ids: Set<string> }[] = [];
  const alle = new Map<string, { id: string; name: string }>();
  const kuerzlich = verschoben(ref, -14);
  let auffaelligeTage = 0;
  for (const [d, einheiten] of tage) {
    const wert = d === bis ? undefined : antwort(einheiten);
    if (d >= kuerzlich && (beschwerden(wert) || einheiten.some(s => beschwerden(s.backTraffic)))) auffaelligeTage++;
    if (!wert || wert === "ausgelassen") continue;
    const uebungen = new Set<string>();
    const ids = new Set<string>();
    for (const s of einheiten) {
      for (const e of s.exercises.filter(trainiert)) {
        const key = JSON.stringify([s.ortId ?? s.ort, e.id, e.modell, e.note]);
        uebungen.add(key);
        ids.add(e.id);
        alle.set(key, { id: e.id, name: e.name });
      }
      for (const e of stabiEintraege(s.rueckenStabi)) {
        uebungen.add(e.id);
        ids.add(e.id);
        alle.set(e.id, { id: e.id, name: STABI[e.id].name });
      }
    }
    beobachtet.push({ wert, uebungen, ids });
  }
  const auffaellig = beobachtet.filter(t => t.wert !== "green").length;
  const muster = [...alle].flatMap(([key, { id, name }]) => {
    const mit = beobachtet.filter(t => t.uebungen.has(key));
    // Dasselbe Bewegungsmuster an einem anderen Modell ist kein Tag ohne die Übung.
    const vergleich = beobachtet.filter(t => !t.ids.has(id));
    const ohne = vergleich.length;
    const nach = mit.filter(t => t.wert !== "green").length;
    const sonst = vergleich.filter(t => t.wert !== "green").length;
    if (mit.length < 3 || ohne < 3 || nach < 2 || nach / mit.length - sonst / ohne < 0.3) return [];
    return [{ name, mit: mit.length, nach, ohne, sonst, abstand: nach / mit.length - sonst / ohne }];
  }).sort((a, b) => b.abstand - a.abstand)
    .filter((m, i, liste) => liste.findIndex(x => x.name === m.name) === i).slice(0, 2);
  return { muster, auffaellig, gesamt: beobachtet.length, wiederholt: auffaelligeTage >= 2 };
}

/** Drei verschiedene Tage mit guten Rückmeldungen direkt und am Folgetag.
 * Nach einer Pause gilt höchstens die zuletzt selbst gewählte Anzahl. */
export function stabiDosis(log: LoggedSession[], id: StabiEintrag["id"], ref = new Date()) {
  // Auch eine ältere, bewusst niedrig gewählte Wiederholungszahl darf
  // durch den Standardwert nach einer langen Pause nicht erhöht werden.
  const tage = gruppiere(log, "", verschoben(ref, -1));
  const kuerzlich = verschoben(ref, -42);
  const geschafft: number[] = [];
  let zuletzt: number | undefined;
  let vorsicht = false;
  let grenze = verschoben(ref, 1 - PAUSE_RUHIG_AB_TAGEN);
  for (const [d, einheiten] of [...tage].sort(([a], [b]) => b.localeCompare(a))) {
    const danach = antwort(einheiten);
    const versuche = einheiten.flatMap(s => stabiEintraege(s.rueckenStabi)
      .filter(e => e.id === id).map(e => ({ menge: e.proSeite, ampel: s.backTraffic })));
    const menge = versuche.length ? Math.min(...versuche.map(v => v.menge)) : undefined;
    zuletzt ??= menge;
    if (d >= kuerzlich && (einheiten.some(s => beschwerden(s.backTraffic)) || beschwerden(danach))) {
      if (geschafft.length) break;
      vorsicht = true;
    }
    if (!menge) continue;
    if (vorsicht || d < grenze || versuche.some(v => v.ampel !== "green") || danach !== "green") break;
    geschafft.push(menge);
    if (geschafft.length === 3) {
      return { menge: Math.min(6, Math.min(...geschafft) + 1),
        tipp: "Dreimal gut vertragen, auch am Folgetag. Bleib bei einer bequemen Anzahl." };
    }
    grenze = verschoben(new Date(d + "T12:00:00"), 1 - PAUSE_RUHIG_AB_TAGEN);
  }
  if (vorsicht) {
    return { menge: Math.min(2, zuletzt ?? 2), tipp: "Steig vorsichtig ein, nur wenn du dich schmerzfrei bewegen kannst." };
  }
  return { menge: Math.min(4, zuletzt ?? 4), tipp: "" };
}
