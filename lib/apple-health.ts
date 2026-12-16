import { todayKey } from "@/lib/session-model";

type Werte = {
  schlafMin?: number;
  ruhepuls?: number;
  /** Streuung der normalen Schlagabstände (SDNN), keine RMSSD-Messung. */
  hrvMs?: number;
  aktivMinGestern?: number;
};

/** Nur diese Zusammenfassung verlässt den lokalen Leser. Sie lebt ausschließlich
 * im geöffneten Check-in. Keine Quelldaten, Kennungen, Dateinamen oder Geräte. */
export type HealthAuszug = Werte & { datum: string; ueblich: Werte };

const MINUTE = 60_000;
const tage = 14;
const KEINE_DATEN =
  "Keine aktuellen Werte gefunden. Prüfe das Datum und die gewählten Health-Daten.";

function begrenze(wert: unknown, min: number, max: number) {
  if (typeof wert === "string" && /^\d+(?:[.,]\d+)?$/.test(wert))
    wert = Number(wert.replace(",", "."));
  return typeof wert === "number" && Number.isFinite(wert) && wert >= min && wert <= max
    ? Math.round(wert)
    : undefined;
}

function tageswerte(werte: Werte): Werte {
  const schlafMin = begrenze(werte.schlafMin, 1, 16 * 60);
  const ruhepuls = begrenze(werte.ruhepuls, 20, 200);
  const hrvMs = begrenze(werte.hrvMs, 1, 300);
  const aktivMinGestern = begrenze(werte.aktivMinGestern, 0, 1440);
  return { schlafMin, ruhepuls, ...(hrvMs != null && { hrvMs }), aktivMinGestern };
}

function auszug(datum: string, werte: Werte, ueblich: Werte): HealthAuszug {
  const aktuell = tageswerte(werte);
  if (Object.values(aktuell).every((n) => n == null)) throw new Error(KEINE_DATEN);
  return { datum, ...aktuell, ueblich };
}

export type HealthEingabe = Partial<Record<Exclude<keyof Werte, "schlafMin"> | "schlafStd", string>>;

/** Die manuelle Eingabe bleibt ebenfalls nur bis zum Schließen im Check-in.
 * Für den Schlaf nutzt die Tastatur hier Stunden statt Minuten. */
export function healthVonHand(aktuell: HealthEingabe, ueblich: HealthEingabe, heute = new Date()) {
  function lese(felder: HealthEingabe) {
    const zahlen: Werte = {};
    for (const key of Object.keys(felder) as (keyof HealthEingabe)[]) {
      const eingabe = felder[key]?.trim();
      if (!eingabe) continue;
      if (!/^\d+(?:[.,]\d+)?$/.test(eingabe)) throw new Error("Bitte gib nur Zahlen ein.");
      const wert = Number(eingabe.replace(",", "."));
      if (key === "schlafStd") zahlen.schlafMin = wert * 60;
      else zahlen[key] = wert;
    }
    const werte = tageswerte(zahlen);
    if (zahlen.schlafMin != null && werte.schlafMin == null)
      throw new Error("Prüfe die Schlafdauer in Stunden (höchstens 16).");
    if (zahlen.ruhepuls != null && werte.ruhepuls == null)
      throw new Error("Prüfe den Ruhepuls (20 bis 200 Schläge/min).");
    if (zahlen.hrvMs != null && werte.hrvMs == null)
      throw new Error("Prüfe die HRV (1 bis 300 ms).");
    if (zahlen.aktivMinGestern != null && werte.aktivMinGestern == null)
      throw new Error("Prüfe die Trainingsminuten (0 bis 1440).");
    return werte;
  }
  const werte = lese(aktuell);
  if (Object.values(werte).every((n) => n == null))
    throw new Error("Gib mindestens einen aktuellen Wert ein.");
  return auszug(todayKey(heute), werte, lese(ueblich));
}

function median(werte: (number | undefined)[], minimum = 5) {
  const liste = werte.filter((n): n is number => n != null).sort((a, b) => a - b);
  if (liste.length < minimum) return undefined;
  const i = liste.length >> 1;
  return liste.length % 2 ? liste[i] : Math.round((liste[i - 1] + liste[i]) / 2);
}

/** Jeder Tag zählt einmal. Wie viele Messungen die Uhr an einzelnen Tagen
 * gemacht hat, verschiebt den Vergleich dadurch nicht. */
function vergleich(vorher: Werte[]): Werte {
  const hrvMs = median(vorher.map((x) => x.hrvMs));
  return {
    schlafMin: median(vorher.map((x) => x.schlafMin)),
    ruhepuls: median(vorher.map((x) => x.ruhepuls)),
    ...(hrvMs != null && { hrvMs }),
    aktivMinGestern: median(vorher.map((x) => x.aktivMinGestern)),
  };
}

function zeitpunkt(datum?: string) {
  // Health exportiert z. B. „2026-03-29 01:45:00 +0100“. Zeitzonenwechsel
  // innerhalb einer Schlafphase müssen die echte Zeitdauer liefern.
  if (!datum) return NaN;
  return Date.parse(
    datum.replace(/^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d) ([+-]\d\d)(\d\d)$/, "$1T$2$3:$4"),
  );
}

type Zeitraum = [start: number, ende: number];

/** Überlappende Aufzeichnungen von Watch, iPhone und Drittapps nur einmal zählen. */
function dauer(zeiten: Zeitraum[]) {
  if (!zeiten.length) return undefined;
  let summe = 0,
    bis = -Infinity;
  for (const [von, ende] of zeiten.sort(([a], [b]) => a - b)) {
    summe += Math.max(0, ende - Math.max(von, bis));
    bis = Math.max(bis, ende);
  }
  return Math.round(summe / MINUTE);
}

const SCHLAF = "HKCategoryTypeIdentifierSleepAnalysis";
const PULS = "HKQuantityTypeIdentifierRestingHeartRate";
const HRV = "HKQuantityTypeIdentifierHeartRateVariabilitySDNN";
const AKTIV = "HKQuantityTypeIdentifierAppleExerciseTime";
const schlaeft = /^HKCategoryValueSleepAnalysisAsleep(?:Core|Deep|REM|Unspecified)?$/;

function lokalerTag(heute: Date, versatz: number, stunde = 0) {
  return new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + versatz, stunde);
}

/** Kurzbefehle dürfen zurückliegende Tageswerte mitliefern. Pauschale
 * Referenzen aus einer Datei oder undatierte Angaben werden nicht verwendet. */
function kurzbefehlVergleich(verlauf: unknown, heute: Date) {
  if (!Array.isArray(verlauf)) return {};
  const gueltig = new Set(Array.from({ length: tage }, (_, i) => todayKey(lokalerTag(heute, -i - 1))));
  const vorher = new Map<string, Werte>();
  for (const tag of verlauf) {
    if (gueltig.has(tag?.datum) && !vorher.has(tag.datum))
      vorher.set(tag.datum, tageswerte(tag));
  }
  return vergleich([...vorher.values()]);
}

function xmlLeser(heute: Date) {
  const tagebuch = Array.from({ length: tage + 1 }, (_, i) => ({
    datum: todayKey(lokalerTag(heute, -i)),
    gestern: todayKey(lokalerTag(heute, -i - 1)),
    nacht: +lokalerTag(heute, -i - 1, 18),
    mittag: +lokalerTag(heute, -i, 12),
    schlaf: [] as Zeitraum[],
    puls: [] as number[],
    hrv: new Map<number, number>(),
    aktiv: [] as Zeitraum[],
    ring: undefined as number | undefined,
  }));
  const fruehestens = todayKey(lokalerTag(heute, -tage - 2));
  function eintrag(tag: string) {
    if (
      !tag.startsWith("<ActivitySummary") &&
      !tag.includes(SCHLAF) &&
      !tag.includes(PULS) &&
      !tag.includes(HRV) &&
      !tag.includes(AKTIV)
    )
      return;
    // Nur Start-Tags lesen, keine XML-Entitäten auflösen oder Ressourcen laden.
    const d: Record<string, string> = Object.create(null);
    for (const m of tag.matchAll(/\s(\w+)="([^"]*)"/g)) d[m[1]] = m[2];
    if (tag.startsWith("<ActivitySummary")) {
      const t = tagebuch.find((x) => x.gestern === d.dateComponents);
      if (t) t.ring = begrenze(d.appleExerciseTime, 0, 1440);
      return;
    }
    if (!d.startDate || d.startDate.slice(0, 10) < fruehestens) return;
    const start = zeitpunkt(d.startDate);
    const ende = zeitpunkt(d.endDate);
    if (!Number.isFinite(start) || !Number.isFinite(ende) || start > ende || ende > +heute) return;
    if (d.type === SCHLAF && schlaeft.test(d.value) && ende - start <= 16 * 60 * MINUTE) {
      // Nachtfenster 18 Uhr bis 12 Uhr am Folgetag. „Im Bett“ und „Wach“
      // allein sind keine Schlafmessung.
      const t = tagebuch.find((x) => x.nacht < ende && x.mittag > start);
      if (t && t.schlaf.length < 5000)
        t.schlaf.push([Math.max(t.nacht, start), Math.min(t.mittag, ende)]);
    } else if (d.type === PULS && (d.unit === "count/min" || d.unit === "bpm")) {
      const puls = begrenze(d.value, 20, 200);
      const t = tagebuch.find((x) => x.datum === todayKey(new Date(start)));
      if (t && puls != null && t.puls.length < 1000) t.puls.push(puls);
    } else if (d.type === HRV && d.unit === "ms") {
      const hrv = begrenze(d.value, 1, 300);
      const tag = todayKey(new Date(start));
      const t = tagebuch.find((x) => x.datum === tag);
      if (t && hrv != null && t.hrv.size < 1000 && !t.hrv.has(start)) t.hrv.set(start, hrv);
    } else if (d.type === AKTIV && d.unit === "min") {
      const min = begrenze(d.value, 1, 1440);
      const tag = todayKey(new Date(start));
      const t = tagebuch.find((x) => x.gestern === tag);
      if (t && min && t.aktiv.length < 5000 && ende - start >= min * MINUTE)
        t.aktiv.push([start, start + min * MINUTE]);
    }
  }

  function ergebnis() {
    const [jetzt, ...vorher] = tagebuch.map((t) => ({
      schlafMin: begrenze(dauer(t.schlaf), 1, 16 * 60),
      ruhepuls: median(t.puls, 1),
      hrvMs: median([...t.hrv.values()], 1),
      aktivMinGestern: t.ring ?? dauer(t.aktiv),
    }));
    return auszug(todayKey(heute), jetzt, vergleich(vorher));
  }
  return { eintrag, ergebnis };
}

/** Apples entpackte export.xml kann sehr groß sein. Der Text wird abschnittsweise
 * gelesen, inklusive über Abschnittsgrenzen reichender Tags. Kleine Kurzbefehle
 * dürfen alternativ Tageswerte als JSON-Wörterbuch bereitstellen. */
export async function leseHealthDatei(
  datei: Blob,
  heute = new Date(),
  optionen: { signal?: AbortSignal; fortschritt?: (prozent: number) => void } = {},
): Promise<HealthAuszug> {
  const decoder = new TextDecoder();
  const xml = xmlLeser(heute);
  const block = 256 * 1024;
  let rest = "",
    anfang = false,
    ende = false,
    zuletzt = -1;
  for (let pos = 0; pos < datei.size; pos += block) {
    if (optionen.signal?.aborted) throw new Error("Abgebrochen");
    const daten = await datei.slice(pos, pos + block).arrayBuffer();
    const text = rest + decoder.decode(daten, { stream: pos + block < datei.size });
    if (pos === 0) {
      if (text.startsWith("PK"))
        throw new Error("Öffne das ZIP zuerst in „Dateien“ und wähle daraus export.xml.");
      if (text.trimStart().startsWith("{") && datei.size <= 16_384) {
        let json;
        try {
          json = JSON.parse(text);
        } catch {
          throw new Error("Ungültige JSON-Datei.");
        }
        if (json.datum !== todayKey(heute))
          throw new Error("Die Datei muss das heutige Datum enthalten.");
        return auszug(json.datum, json, kurzbefehlVergleich(json.verlauf, heute));
      }
    }
    anfang ||= /<HealthData[\s>]/.test(text);
    ende ||= text.includes("</HealthData>");
    if (pos === 0 && !anfang)
      throw new Error("Wähle die entpackte export.xml oder die JSON-Datei deines Kurzbefehls.");
    for (const m of text.matchAll(/<(?:Record|ActivitySummary)\s[^<>]*>/g)) xml.eintrag(m[0]);
    const start = text.lastIndexOf("<");
    rest = start > text.lastIndexOf(">") && text.length - start < 65536 ? text.slice(start) : "";
    const prozent = Math.min(100, Math.floor(((pos + block) * 100) / datei.size));
    if (prozent !== zuletzt) optionen.fortschritt?.(prozent);
    zuletzt = prozent;
  }
  if (!ende) throw new Error("Unvollständige Health-Datei. Bitte export.xml erneut auswählen.");
  return xml.ergebnis();
}

/** Vorsichtige Vorschläge zum Bestätigen, keine automatische Heraufstufung.
 * Auffällige Einzelwerte beim Puls oder Training allein ändern keine Energie. */
export function healthVorschlag(h: HealthAuszug) {
  const kurz =
    h.schlafMin != null &&
    (h.schlafMin < 360 || (h.ueblich.schlafMin != null && h.schlafMin <= h.ueblich.schlafMin - 90));
  const puls =
    h.ruhepuls != null && h.ueblich.ruhepuls != null && h.ruhepuls >= h.ueblich.ruhepuls + 8;
  // Trainingsregel, kein klinischer Grenzwert. Eine einzelne HRV-Abweichung
  // (z. B. andere Messzeit) rechtfertigt keine Änderung des Plans.
  const hrv =
    h.hrvMs != null && h.ueblich.hrvMs != null &&
    h.hrvMs <= h.ueblich.hrvMs * 0.75 && h.ueblich.hrvMs - h.hrvMs >= 5;
  const aktiv =
    h.aktivMinGestern != null &&
    h.ueblich.aktivMinGestern != null &&
    h.aktivMinGestern >= Math.max(60, 2 * h.ueblich.aktivMinGestern);
  return {
    kurz, puls, aktiv, ...(h.hrvMs != null && { hrv }),
    energieNiedrig: [kurz, puls, aktiv, hrv].filter(Boolean).length >= 2,
  };
}
