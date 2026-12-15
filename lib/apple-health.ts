import { todayKey } from "@/lib/session-model";

type Werte = {
  schlafMin?: number;
  ruhepuls?: number;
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

function auszug(datum: string, werte: Werte, ueblich: Werte): HealthAuszug {
  const schlafMin = begrenze(werte.schlafMin, 1, 16 * 60);
  const ruhepuls = begrenze(werte.ruhepuls, 20, 200);
  const aktivMinGestern = begrenze(werte.aktivMinGestern, 0, 1440);
  if (schlafMin == null && ruhepuls == null && aktivMinGestern == null)
    throw new Error(KEINE_DATEN);
  return { datum, schlafMin, ruhepuls, aktivMinGestern, ueblich };
}

function median(werte: (number | undefined)[], minimum = 5) {
  const liste = werte.filter((n): n is number => n != null).sort((a, b) => a - b);
  if (liste.length < minimum) return undefined;
  const i = liste.length >> 1;
  return liste.length % 2 ? liste[i] : Math.round((liste[i - 1] + liste[i]) / 2);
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
const AKTIV = "HKQuantityTypeIdentifierAppleExerciseTime";
const schlaeft = /^HKCategoryValueSleepAnalysisAsleep(?:Core|Deep|REM|Unspecified)?$/;

function lokalerTag(heute: Date, versatz: number, stunde = 0) {
  return new Date(heute.getFullYear(), heute.getMonth(), heute.getDate() + versatz, stunde);
}

function xmlLeser(heute: Date) {
  const tagebuch = Array.from({ length: tage + 1 }, (_, i) => ({
    datum: todayKey(lokalerTag(heute, -i)),
    gestern: todayKey(lokalerTag(heute, -i - 1)),
    nacht: +lokalerTag(heute, -i - 1, 18),
    mittag: +lokalerTag(heute, -i, 12),
    schlaf: [] as Zeitraum[],
    puls: [] as number[],
    aktiv: [] as Zeitraum[],
    ring: undefined as number | undefined,
  }));
  const fruehestens = todayKey(lokalerTag(heute, -tage - 2));
  function eintrag(tag: string) {
    if (
      !tag.startsWith("<ActivitySummary") &&
      !tag.includes(SCHLAF) &&
      !tag.includes(PULS) &&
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
      aktivMinGestern: t.ring ?? dauer(t.aktiv),
    }));
    return auszug(todayKey(heute), jetzt, {
      schlafMin: median(vorher.map((x) => x.schlafMin)),
      ruhepuls: median(vorher.map((x) => x.ruhepuls)),
      aktivMinGestern: median(vorher.map((x) => x.aktivMinGestern)),
    });
  }
  return { eintrag, ergebnis };
}

/** Apples entpackte export.xml kann sehr groß sein. Der Text wird abschnittsweise
 * gelesen, inklusive über Abschnittsgrenzen reichender Tags. Kleine Kurzbefehle
 * dürfen alternativ die drei Tageswerte als JSON-Wörterbuch bereitstellen. */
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
        return auszug(json.datum, json, {});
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
  const aktiv =
    h.aktivMinGestern != null &&
    h.ueblich.aktivMinGestern != null &&
    h.aktivMinGestern >= Math.max(60, 2 * h.ueblich.aktivMinGestern);
  return { kurz, puls, aktiv, energieNiedrig: Number(kurz) + Number(puls) + Number(aktiv) >= 2 };
}
