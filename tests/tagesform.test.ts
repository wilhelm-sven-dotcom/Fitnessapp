import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { healthVorschlag, leseHealthDatei } from "@/lib/apple-health";
import { applySetDelta, startScale } from "@/lib/active-session";
import { LIB } from "@/lib/exercises";
import { band, NEUTRAL_SCALE, readinessScore, tagesformText } from "@/lib/readiness";
import { todayKey, type DailySession } from "@/lib/session-model";
import type { AppSettings } from "@/lib/types";

const jetzt = new Date(2026, 2, 19, 17);
const datum = todayKey(jetzt);
const datei = (text: string) => new Blob([text]);
const xml = (text: string) =>
  datei(`<?xml version="1.0"?><HealthData locale="de_DE">${text}</HealthData>`);
const json = (daten: object) => datei(JSON.stringify({ datum, ...daten }));
const zeit = (tag: number, std: number) => new Date(2026, 2, tag, std).toISOString();
const schlaf = (art: string, von: string, bis: string) =>
  `<Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysis${art}" startDate="${von}" endDate="${bis}"/>`;
const puls = (tag: number, bpm: number) =>
  `<Record type="HKQuantityTypeIdentifierRestingHeartRate" unit="count/min" value="${bpm}" startDate="${zeit(tag, 9)}" endDate="${zeit(tag, 9)}"/>`;
const aktiv = (tag: number, min: number) =>
  `<ActivitySummary dateComponents="${todayKey(new Date(2026, 2, tag))}" appleExerciseTime="${min}" />`;

describe("Tagesform mit Muskelkater", () => {
  const gut = { sleep: 3, energy: 3, back: 3 } as const;
  const settings = { autoregOn: true } as AppSettings;
  test("starker Muskelkater, schlechte Energie oder Rückenbeschwerden haben Vorrang", () => {
    assert.equal(band(readinessScore(gut)), "high");
    assert.equal(band(readinessScore({ ...gut, soreness: 1 })), "mid");
    for (const fall of [{ soreness: 2 }, { energy: 1 }, { back: 1 }]) {
      assert.equal(band(readinessScore({ ...gut, ...fall })), "low");
    }
    assert.equal(band(readinessScore({ ...gut, sleep: 1 })), "mid");
    assert.equal(band(readinessScore({ sleep: 1, energy: 2, back: 2 })), "low");
    assert.equal(tagesformText(null), "Tagesform noch offen.");
  });
  test("schont im Trainingsplan, ohne kurze Einträge zu erhöhen", () => {
    const eingabe = { ...gut, soreness: 2 as const };
    const wert = { ...eingabe, score: readinessScore(eingabe) };
    const skala = startScale(settings, wert);
    assert.deepEqual(skala, { setDelta: -1, loadMult: 0.95, cap: true });
    const basis = {
      id: "p",
      date: datum,
      createdAt: jetzt.toISOString(),
      name: "p",
      focus: "",
      briefing: "",
      items: ["leg_press", "cable_row", "chest_press_machine"].map((exerciseId, i) => ({
        exerciseId,
        sets: i + 1,
        id: exerciseId,
        why: "",
        intro: "",
        repLow: 8,
        repHigh: 10,
      })),
      schemaVersion: 1,
      source: "manuell",
    } as DailySession;
    assert.deepEqual(
      applySetDelta(basis, LIB, skala).items.map((x) => x.sets),
      [1, 2, 2],
    );
    assert.deepEqual(startScale({ ...settings, autoregOn: false }, wert), NEUTRAL_SCALE);
    assert.deepEqual(startScale(settings, null), NEUTRAL_SCALE);
    assert.match(tagesformText(wert), /leichter/);
  });
});

describe("Lokaler Health-Import", () => {
  test("liest nur datierte Tageswerte aus Kurzbefehl und verwirft weitere Daten", async () => {
    const wert = await leseHealthDatei(
      json({
        schlafMin: 325,
        ruhepuls: "56,8",
        aktivMinGestern: 12,
        name: "A",
        ueblich: { ruhepuls: 40 },
      }),
      jetzt,
    );
    assert.deepEqual(wert, {
      datum,
      schlafMin: 325,
      ruhepuls: 57,
      aktivMinGestern: 12,
      ueblich: {},
    });
    assert.deepEqual(healthVorschlag(wert), {
      kurz: true,
      puls: false,
      aktiv: false,
      energieNiedrig: false,
    });
    await assert.rejects(
      leseHealthDatei(json({ datum: "2026-03-18", ruhepuls: 58 }), jetzt),
      /Datum/,
    );
    await assert.rejects(
      leseHealthDatei(json({ schlafMin: null, ruhepuls: 0, aktivMinGestern: -3 }), jetzt),
      /Keine aktuellen/,
    );
  });
  test("zählt zusammenhängenden Schlaf und Ringminuten einmal, ignoriert Wachzeit, fremde Tage und andere Messwerte", async () => {
    const training = `<Record type="HKQuantityTypeIdentifierAppleExerciseTime" unit="min" value="60" startDate="${zeit(18, 9)}" endDate="${zeit(18, 10)}"/>`;
    const werte = await leseHealthDatei(
      xml(
        [
          schlaf("InBed", zeit(18, 19), zeit(19, 11)),
          schlaf("Asleep", zeit(18, 23), zeit(19, 3)),
          schlaf("AsleepCore", zeit(19, 0), zeit(19, 2)),
          schlaf("AsleepDeep", zeit(19, 0), zeit(19, 4)),
          schlaf("Awake", zeit(19, 4), zeit(19, 5)),
          schlaf("AsleepREM", zeit(19, 5), zeit(19, 6)),
          schlaf("AsleepUnspecified", zeit(19, 6), zeit(19, 7)),
          schlaf("Asleep", zeit(19, 13), zeit(19, 14)),
          training,
          training,
          aktiv(18, 32),
          aktiv(19, 100),
          puls(18, 61),
          puls(19, 65),
          puls(19, 67),
          puls(20, 71),
          puls(19, 99).replace("RestingHeartRate", "HeartRate"),
        ].join(""),
      ),
      jetzt,
    );
    assert.deepEqual(werte, {
      datum,
      schlafMin: 420,
      ruhepuls: 66,
      aktivMinGestern: 32,
      ueblich: { schlafMin: undefined, ruhepuls: undefined, aktivMinGestern: undefined },
    });
    assert.equal((await leseHealthDatei(xml(training + training), jetzt)).aktivMinGestern, 60);
  });
  test("mindestens fünf frühere Tage je Signal und zwei Hinweise für niedrigere Energie", async () => {
    const vorher = [1, 2, 3, 4, 5].map(
      (i) =>
        puls(19 - i, i === 3 ? 100 : 55) +
        aktiv(18 - i, 32) +
        schlaf("Asleep", zeit(18 - i, 23), zeit(19 - i, 7)),
    );
    const heute = puls(19, 66) + aktiv(18, 80) + schlaf("Asleep", zeit(18, 23), zeit(19, 5));
    const kurz = await leseHealthDatei(xml(vorher.slice(1).join("") + heute), jetzt);
    assert.equal(healthVorschlag(kurz).energieNiedrig, false);
    const lang = await leseHealthDatei(xml(vorher.join("") + heute), jetzt);
    assert.deepEqual(lang.ueblich, { schlafMin: 480, ruhepuls: 55, aktivMinGestern: 32 });
    assert.deepEqual(healthVorschlag(lang), {
      kurz: true,
      aktiv: true,
      puls: true,
      energieNiedrig: true,
    });
    assert.equal(
      healthVorschlag({ ...lang, schlafMin: 480, aktivMinGestern: 20 }).energieNiedrig,
      false,
    );
  });
  test("verarbeitet einen geteilten Record und Apples Zeitzonenformat ohne das ganze Dokument zu laden", async () => {
    // Testuhrzeiten bleiben unabhängig von der Zeitzone des Rechners im Nachtfenster.
    const appleZeit = (stunde: number, offset: number) => {
      const zeit = new Date(+new Date(2026, 2, 19, stunde) + offset * 3_600_000);
      return zeit.toISOString().slice(0, 19).replace("T", " ") + ` +0${offset}00`;
    };
    const wert = await leseHealthDatei(
      xml(" ".repeat(262000) + schlaf("Asleep", appleZeit(2, 1), appleZeit(7, 2))),
      jetzt,
    );
    assert.equal(wert.schlafMin, 300);
  });
  test("weist fehlende oder unvollständige Daten ab und erlaubt den Abbruch", async () => {
    await assert.rejects(leseHealthDatei(datei("PKzip"), jetzt), /ZIP/);
    await assert.rejects(
      leseHealthDatei(datei("<HealthData>" + puls(19, 64)), jetzt),
      /Unvollständig/,
    );
    await assert.rejects(leseHealthDatei(xml(puls(15, 64)), jetzt), /Keine aktuellen/);
    await assert.rejects(leseHealthDatei(datei("gar keine Health-Datei"), jetzt), /entpackte/);
    const ctrl = new AbortController();
    await assert.rejects(
      leseHealthDatei(xml(" ".repeat(300000) + puls(19, 64)), jetzt, {
        signal: ctrl.signal,
        fortschritt: () => ctrl.abort(),
      }),
      /Abgebrochen/,
    );
  });
});
