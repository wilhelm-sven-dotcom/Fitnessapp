import { fmtDateShort, fmtGewicht } from "@/lib/format";
import { schontMuskeln } from "@/lib/erholung";
import { eindeutigesModell, istModell, modelleFuer } from "@/lib/life-fitness";
import type { PhaseState } from "@/lib/periodization";
import { linearFit } from "@/lib/projection";
import { band } from "@/lib/readiness";
import { workSets } from "@/lib/stats";
import type { AppSettings, Exercise, GymProfile, Kraftziel, LoggedSession, ModellKey, Muscle, Readiness } from "@/lib/types";
import { muscleOf } from "@/lib/volume";
import { TAG_MS } from "@/lib/zeit";

const tag = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / TAG_MS;

interface Satz {
  kg: number;
  wdh: number;
  rir?: number;
}
export interface Krafttag {
  date: string;
  tag: number;
  saetze: Satz[];
  modell?: ModellKey;
  notiz: string;
  normal: boolean;
}

/** Bestehende Ziele ohne Modell bleiben nutzbar. Neue Ziele werden mit
 * der eindeutigen Studioauswahl gespeichert, auch bei gleicher Übungs-ID. */
export type Modellziel = Kraftziel & { modell?: ModellKey };

export function gespeicherteZiele(settings: Pick<AppSettings, "kraftziele">): Modellziel[] {
  return Array.isArray(settings.kraftziele)
    ? settings.kraftziele.filter(
        (z: Modellziel) =>
          z &&
          typeof z.ortId === "string" &&
          typeof z.exId === "string" &&
          (z.modell == null || istModell(z.modell)) &&
          Number.isFinite(z.kg) &&
          z.kg > 0 &&
          Number.isSafeInteger(z.wdh) &&
          z.wdh > 0,
      )
    : [];
}

export function zielPasst(z: Modellziel, ex: Exercise, ort: GymProfile) {
  return z.ortId === ort.id && z.exId === ex.id &&
    (!z.modell || z.modell === eindeutigesModell(ex, ort.equip));
}

const notiz = (s?: string) => typeof s === "string" ? s.trim().replace(/\s+/g, " ").toLowerCase() : "";

export function aufStufe(kg: number, schritt: number) {
  return Number.isFinite(kg) && kg > 0 && Math.abs(kg / schritt - Math.round(kg / schritt)) < 1e-6;
}

export function zielUebung(ex: Exercise) {
  return ex.weighted && ex.unit === "Wdh" && ex.pattern !== "cardio";
}

/**
 * Orts-IDs inkl. eindeutiger früherer Namen liefert mitOrtsbezug.
 * Geräte und Hilfsmittel trennen, auch bei gleicher Übungs-ID.
 * Pro Kalendertag zählt der letzte Eintrag, unabhängig von Importreihenfolge.
 */
export function kraftreihen(
  log: readonly LoggedSession[],
  ortId: string,
  exIds: ReadonlySet<string>,
  ref = new Date(),
) {
  const proUebung = new Map<string, Map<number, Krafttag>>();
  let neustart = -Infinity;
  for (const s of log) {
    const d = new Date(s.date);
    if (!(d <= ref)) continue;
    const t = tag(d);
    if (s.isBackReset || s.isDeload) neustart = Math.max(neustart, t);
    if (!ortId || s.ortId !== ortId) continue;
    for (const e of s.exercises ?? []) {
      if (!exIds.has(e.id) || e.unit !== "Wdh") continue;
      const tage = proUebung.get(e.id) ?? new Map<number, Krafttag>();
      const bisher = tage.get(t);
      if (bisher && Date.parse(bisher.date) > d.getTime()) continue;
      const arbeit = workSets(e.sets);
      const saetze = arbeit
        .map(({ weight, reps, rir }) => ({ kg: Number(weight), wdh: Number(reps), rir }))
        .filter(
          (a) => Number.isFinite(a.kg) && a.kg > 0 && Number.isSafeInteger(a.wdh) && a.wdh > 0,
        );
      const normal =
        !s.isDeload &&
        !s.isExam &&
        !s.isBackReset &&
        (!s.backTraffic || s.backTraffic === "green") &&
        (!s.readiness || (Number.isFinite(s.readiness.score) && band(s.readiness.score) !== "low")) &&
        saetze.length === arbeit.length &&
        saetze.length > 0;
      tage.set(t, {
        date: s.date, tag: t, modell: e.modell, notiz: notiz(e.note), normal,
        saetze: normal ? saetze : [],
      });
      proUebung.set(e.id, tage);
    }
  }
  const reihen = new Map<string, Krafttag[]>();
  for (const [id, tage] of proUebung) {
    const alle = [...tage.values()].sort((a, b) => a.tag - b.tag);
    const aktuell = alle[alle.length - 1];
    // Nur die jüngste Konfiguration darf als Vergleich dienen. Ein bewusster
    // Neustart trennt die Trendlinie, frühere Meilensteine bleiben bestehen.
    const passt = (t: Krafttag) => t.modell === aktuell.modell && t.notiz === aktuell.notiz;
    const reihe = alle.filter(passt);
    const zuletztAnders = alle.reduce(
      (bis, t) => (!passt(t) ? t.tag : bis),
      neustart,
    );
    for (const t of reihe) if (t.tag <= zuletztAnders) t.normal = false;
    reihen.set(id, reihe);
  }
  return reihen;
}

function letzteSerie(tage: Krafttag[], ref: Date, wochen: number) {
  const heute = tag(ref);
  let i = tage.length,
    bis = heute;
  while (i > 0) {
    const t = tage[i - 1];
    if (!t.normal || bis - t.tag > 14 || heute - t.tag > wochen * 7) break;
    bis = t.tag;
    i--;
  }
  return tage.slice(i);
}

export interface Marke extends Satz {
  date: string;
  tag: number;
}
export interface Zielstand {
  marken: Marke[];
  erreicht?: Marke;
  serie: Marke[];
  hinweis: string;
  wochen?: [number, number];
  zeitraum?: string;
}

function schwerster(t: Krafttag, wdh: number): Marke | undefined {
  let satz: Satz | undefined;
  for (const s of t.saetze) {
    if (s.wdh >= wdh && (!satz || s.kg > satz.kg || (s.kg === satz.kg && s.wdh > satz.wdh)))
      satz = s;
  }
  return satz && { ...satz, date: t.date, tag: t.tag };
}

function vergleichbareReserve(a: Satz, b: Satz) {
  if (a.rir == null || b.rir == null) return a.rir == null && b.rir == null;
  return a.rir >= 0 && b.rir >= 0 && a.rir < 3 && b.rir < 3 && Math.abs(a.rir - b.rir) <= 1;
}

export function meilensteine(tage: Krafttag[], wdh: number) {
  const marken: Marke[] = [];
  let best = 0;
  for (const t of tage) {
    const s = schwerster(t, wdh);
    if (s && s.kg > best) {
      best = s.kg;
      marken.push(s);
    }
  }
  return marken;
}

/** Datengrundlage ist das tatsächlich bewegte Gewicht bei mindestens der
 * Zielwiederholungszahl. Keine Gleichsetzung mit dem geschätzten 1RM.
 * Das Zeitfenster variiert mit dem Weglassen einzelner Vergleichstage.
 * Es ist eine Szenariospanne, kein statistisches Konfidenzintervall. */
export function zielstand(
  tage: Krafttag[],
  ziel: Pick<Kraftziel, "kg" | "wdh">,
  schritt: number,
  phase?: PhaseState,
  ref = new Date(),
): Zielstand {
  const marken = meilensteine(tage, ziel.wdh);
  const erreicht = marken.find((m) => m.kg >= ziel.kg);
  const serie: Marke[] = [];
  const basis = { marken, erreicht, serie };
  const ohne = (hinweis: string): Zielstand => ({ ...basis, hinweis });
  const tageMitLast = letzteSerie(tage, ref, 12);
  for (let i = tageMitLast.length - 1; i >= 0; i--) {
    const s = schwerster(tageMitLast[i], ziel.wdh);
    if (!s || !aufStufe(s.kg, schritt) || !vergleichbareReserve(s, serie[serie.length - 1] ?? s)) break;
    serie.unshift(s);
  }
  if (erreicht) return ohne("Erstmals erreicht am " + fmtDateShort(erreicht.date) + ".");
  if (!aufStufe(ziel.kg, schritt))
    return ohne("Deine Gewichtsstufe hat sich geändert. Prüfe dein Ziel.");
  if (phase?.returning || phase?.due || phase?.phase === "entlastung")
    return ohne("Nach der Erholungsphase lässt sich dein Ziel wieder besser einschätzen.");
  if (tage.length && tag(ref) - tage[tage.length - 1].tag > 14)
    return ohne(
      "Dein letzter Eintrag liegt mehr als zwei Wochen zurück. Sammle zunächst neue Vergleichswerte.",
    );
  const aktuell = serie[serie.length - 1];
  if (!tage.length)
    return ohne("Noch keine Einträge für diese Übung. Für eine Schätzung brauche ich vier vergleichbare Tage über mindestens drei Wochen.");
  if (!tage[tage.length - 1].normal)
    return ohne("Der letzte Eintrag ist kein regulärer Vergleichstag. Die Prognose pausiert bis zu neuen vergleichbaren Einträgen.");
  if (!aktuell)
    return ohne("Zuletzt fehlte ein passender Satz. Achte auf Zielwiederholungen, Gewichtsstufe und eine vergleichbare Reserve.");
  if (serie.length < 4 || aktuell.tag - serie[0].tag < 21)
    return ohne(
      "Für eine Schätzung fehlen noch Vergleichstage. Nötig sind mindestens vier über drei Wochen.",
    );
  if (
    aktuell.wdh < serie[0].wdh ||
    aktuell.kg <= serie[0].kg ||
    aktuell.kg < serie[serie.length - 2].kg ||
    aktuell.kg <= serie[serie.length - 3].kg ||
    (aktuell.rir ?? 0) < (serie[0].rir ?? 0)
  )
    return ohne(
      "Zuletzt kein klarer Anstieg bei ähnlichen Wiederholungen und ähnlicher Reserve. Ein Termin wäre zu unsicher.",
    );

  const punkte = serie.map((s) => ({ x: (s.tag - aktuell.tag) / 7, y: s.kg }));
  const steigung = punkte.map((_, i) => linearFit(punkte.filter((_, k) => k !== i)).slope);
  const langsam = Math.min(...steigung),
    schnell = Math.max(...steigung);
  if (langsam <= 0 || schnell > 3 * langsam)
    return ohne("Einzelne Tage verändern deinen Trend noch zu stark für eine Schätzung.");
  const rest = ziel.kg - aktuell.kg;
  const spaet = Math.ceil(rest / langsam - 1e-8);
  if (spaet > Math.min(12, -punkte[0].x))
    return ohne(
      "Dein Gewicht steigt. Das Ziel liegt noch außerhalb des verlässlich abschätzbaren Zeitraums.",
    );
  const frueh = Math.max(1, Math.floor(rest / schnell + 1e-8) - 1);
  const bis = Math.min(12, spaet + 1);
  const datum = (wochen: number) => {
    const d = new Date(aktuell.date);
    d.setDate(d.getDate() + wochen * 7);
    return fmtDateShort(d);
  };
  if (aktuell.tag + 7 * bis <= tag(ref))
    return ohne("Das bisherige Zeitfenster ist vorbei. Für die nächste Schätzung fehlt ein neuer Vergleichstag.");
  return {
    ...basis,
    wochen: [frueh, bis],
    zeitraum: datum(frueh) + " – " + datum(bis),
    hinweis:
      "Grob " +
      frueh +
      "–" +
      bis +
      " Wochen ab " +
      fmtDateShort(aktuell.date) +
      " bei ähnlichem Verlauf.",
  };
}

interface Kraftkontext {
  activeGym?: GymProfile | null;
  exerciseNotes?: Record<string, string>;
  geschont?: readonly Muscle[];
  plateaus?: readonly { exId: string }[];
  backSafeActive?: boolean;
  todayReadiness?: Readiness | null;
  phase?: PhaseState;
  ref?: Date;
}

/** Unverbindlicher Ausblick bis zum nächsten Ziel. Das ist keine
 * Empfehlung, das Gewicht im nächsten Satz um 5 kg zu erhöhen. */
export function kraftprognose(
  ex: Exercise,
  tage: Krafttag[],
  ziel: { kg?: number; wdh: number },
  schritt: number,
  kontext: Kraftkontext,
) {
  const { activeGym, exerciseNotes, geschont, plateaus, backSafeActive, todayReadiness, phase, ref } = kontext;
  const modelle = activeGym ? modelleFuer(ex, activeGym.equip) : [];
  const modell = modelle.length === 1 ? modelle[0] : undefined;
  const zuletzt = tage[tage.length - 1];
  // Auch eine Änderung in den Einstellungen vor der nächsten Einheit
  // berücksichtigen. Alte Einträge ohne Modell nur untereinander vergleichen.
  const wechsel = modelle.length > 1
    ? "Mehrere passende Geräte. Für die Prognose muss in deinem Studio ein Modell eindeutig sein."
    : activeGym && zuletzt?.modell && zuletzt.modell !== modell?.key
      ? "Das Gerät hat gewechselt. Für dieses Modell brauche ich neue Vergleichstage."
      : exerciseNotes && zuletzt && zuletzt.notiz !== notiz(exerciseNotes[ex.id])
        ? "Die Ausführungsnotiz hat sich geändert. Für diese Variante brauche ich neue Vergleichstage."
        : "";
  const pause = !schontMuskeln(ex, geschont) || (backSafeActive && ex.backCaution)
    ? "Heute ist Schonung eingeplant. Die Prognose pausiert, bis du wieder bereit bist."
    : todayReadiness && band(todayReadiness.score) === "low"
      ? "Bei niedriger Tagesform hat Erholung Vorrang. Die Prognose pausiert heute."
      : plateaus?.some((p) => p.exId === ex.id)
        ? "Mögliches Plateau. Für eine neue Prognose warte ich auf eine bestätigte Steigerung."
        : "";
  const daten = wechsel ? [] : tage;
  const marken = meilensteine(daten, ziel.wdh);
  const best = marken[marken.length - 1];
  const plusFuenf = best && aufStufe(best.kg + 5, schritt) ? best.kg + 5 : undefined;
  const naechsteStufe = best ? (Math.floor(best.kg / schritt + 1e-6) + 1) * schritt : undefined;
  const vorschlag = plusFuenf ?? naechsteStufe;
  const bewerte = (kg: number) => {
    const stand = zielstand(daten, { kg, wdh: ziel.wdh }, schritt, phase, ref);
    if (stand.erreicht || !(wechsel || pause)) return stand;
    return { ...stand, hinweis: wechsel || pause, wochen: undefined, zeitraum: undefined };
  };
  const stand = bewerte(ziel.kg ?? vorschlag ?? schritt);
  const danach = stand.erreicht && vorschlag != null ? bewerte(vorschlag) : undefined;
  return {
    stand, danach, best, vorschlag, naechsteStufe, modell,
    ohneModell: !!(modell && zuletzt && !zuletzt.modell),
  };
}

export interface Muskeltrend {
  muskel: Muscle;
  name: string;
  tage: number;
  start: string;
  ende: string;
  trend: "plus" | "stabil" | "rueckgang";
}

/** Nur der erste Arbeitssatz mit ähnlicher Reserve. Der spätere
 * Ermüdungsverlauf ist von Pausen und etwaigen Supersätzen abhängig. */
export function muskeltrends(
  log: readonly LoggedSession[],
  ortId: string,
  lib: readonly Exercise[],
  ref = new Date(),
) {
  const reihen = kraftreihen(log, ortId, new Set(lib.filter(zielUebung).map((ex) => ex.id)), ref);
  const ergebnis: Muskeltrend[] = [];
  const zeile = (s: Satz) => fmtGewicht(s.kg) + " kg × " + s.wdh;
  for (const ex of lib) {
    const tage = letzteSerie(reihen.get(ex.id) ?? [], ref, 8);
    if (tage.length < 4 || tage[tage.length - 1].tag - tage[0].tag < 14) continue;
    const saetze = tage.map((t) => t.saetze[0]);
    const a = saetze[0],
      b = saetze[saetze.length - 1];
    if (saetze.some((s) => !vergleichbareReserve(a, s))) continue;
    const anfang = saetze.slice(0, 2);
    const ende = saetze.slice(-2);
    const plus = ende.every((neu) =>
      anfang.every(
        (alt) =>
          neu.kg >= alt.kg &&
          neu.wdh >= alt.wdh &&
          (neu.kg > alt.kg || neu.wdh > alt.wdh) &&
          (neu.rir ?? 0) >= (alt.rir ?? 0),
      ),
    );
    const rueckgang = ende.every((neu) =>
      anfang.every(
        (alt) =>
          neu.kg <= alt.kg &&
          neu.wdh <= alt.wdh &&
          (neu.kg < alt.kg || neu.wdh < alt.wdh) &&
          (neu.rir ?? 0) <= (alt.rir ?? 0),
      ),
    );
    const gleich = saetze.every((s) => s.kg === a.kg && s.wdh === a.wdh && s.rir === a.rir);
    if (!plus && !rueckgang && !gleich) continue;
    ergebnis.push({
      muskel: muscleOf(ex).primary,
      name: ex.name,
      tage: tage.length,
      start: zeile(a),
      ende: zeile(b),
      trend: plus ? "plus" : gleich ? "stabil" : "rueckgang",
    });
  }
  const rang = { rueckgang: 0, stabil: 1, plus: 2 };
  return ergebnis.sort((a, b) => rang[a.trend] - rang[b.trend] || b.tage - a.tage);
}
