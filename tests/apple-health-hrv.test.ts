import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { healthVonHand, healthVorschlag, leseHealthDatei } from "@/lib/apple-health";
import { todayKey } from "@/lib/session-model";

const jetzt = new Date(2026, 2, 19, 13);
const datum = todayKey(jetzt);
const tage = [5, 6, 7, 8, 18];
const zeit = (tag: number, std: number) => new Date(2026, 2, tag, std).toISOString();
const json = (daten: object) => new Blob([JSON.stringify({ datum, ...daten })]);
const xml = (text: string) => new Blob(["<HealthData>", text, "</HealthData>"]);
function messung(tag: number, wert: number, std = 8, einheit = "ms") {
  return `<Record type="HKQuantityTypeIdentifierHeartRateVariabilitySDNN" unit="${einheit}" value="${wert}" startDate="${zeit(tag, std)}" endDate="${zeit(tag, std)}"/>`;
}

describe("Herzfrequenzvariabilität im lokalen Check-in", () => {
  test("erkennt nur abgeschlossene SDNN-Messungen und zählt doppelte Zeitstempel einmal", async () => {
    const daten = [
      messung(18, 60), messung(19, 81, 3, "s"),
      messung(19, 0), messung(19, 400), messung(19, 29.7), messung(19, 29.7),
      messung(19, 50, 9), messung(19, 93, 10).replace("SDNN", "RMSSD"),
      messung(19, 25, 16), messung(20, 33),
    ];
    const wert = await leseHealthDatei(xml(daten.join("")), jetzt);
    assert.equal(wert.hrvMs, 40);
    assert.equal(wert.ueblich.hrvMs, undefined);
    assert.equal(healthVorschlag(wert).hrv, false);
    await assert.rejects(leseHealthDatei(xml(messung(19, 22, 14)), jetzt), /Keine aktuellen/);
  });

  test("XML vergleicht den Tagesmedian an fünf verschiedenen Vortagen aus 14", async () => {
    const heute = messung(19, 40);
    const tagMitVielenMessungen = [1, 2, 3, 4, 5, 6, 7, 8].map(i => messung(6, 200, i)).join("");
    const vier = [messung(4, 71), tagMitVielenMessungen, messung(5, 60), messung(7, 63), messung(8, 58)];
    const wenig = await leseHealthDatei(xml(vier.join("") + heute), jetzt);
    assert.equal(wenig.ueblich.hrvMs, undefined);
    const wert = await leseHealthDatei(xml(vier.join("") + messung(18, 57) + heute), jetzt);
    assert.equal(wert.ueblich.hrvMs, 60);
    assert.equal(healthVorschlag(wert).hrv, true);
    assert.equal(healthVorschlag(wert).energieNiedrig, false);
  });

  test("Kurzbefehle brauchen datierte Tageswerte und dürfen keine Referenzwerte vorgeben", async () => {
    const verlauf = tage.map(tag => ({
      datum: todayKey(new Date(2026, 2, tag)), hrvMs: "60,2", ruhepuls: 55, geheim: "A",
    }));
    const probe = {
      hrvMs: 41, ruhepuls: 64, ueblich: { hrvMs: 90, ruhepuls: 38 },
      verlauf: [...verlauf.slice(1), verlauf[1], { datum, hrvMs: 83 }, { datum: "2026-03-20", hrvMs: 40 },
        { datum: "2026-03-04", hrvMs: 80 }, { hrvMs: 50 }, null],
    };
    const kurz = await leseHealthDatei(json(probe), jetzt);
    assert.equal(kurz.ueblich.hrvMs, undefined);
    assert.equal(healthVorschlag(kurz).energieNiedrig, false);
    const lang = await leseHealthDatei(json({ ...probe, verlauf }), jetzt);
    assert.equal(lang.ueblich.hrvMs, 60);
    assert.equal(lang.ueblich.ruhepuls, 55);
    assert.equal(healthVorschlag(lang).energieNiedrig, true);
    assert.doesNotMatch(JSON.stringify(lang), /verlauf|geheim|2026-03-18/);
  });

  test("von Hand sind Schlafstunden, Ruhepuls, HRV und gestrige Aktivität optional", () => {
    const normal = { schlafStd: "7,5", hrvMs: "60", ruhepuls: "57", aktivMinGestern: "30" };
    const jetztWert = { schlafStd: "6,5", hrvMs: "45", ruhepuls: "65", aktivMinGestern: "0" };
    const h = healthVonHand(jetztWert, normal, jetzt);
    assert.equal(h.datum, datum);
    assert.equal(h.schlafMin, 390);
    assert.equal(h.ueblich.schlafMin, 450);
    assert.equal(h.aktivMinGestern, 0);
    assert.deepEqual(healthVorschlag(h), {
      kurz: false, puls: true, aktiv: false, hrv: true, energieNiedrig: true,
    });
    assert.equal(healthVorschlag({ ...h, hrvMs: 46 }).energieNiedrig, false);
    assert.equal(healthVorschlag(healthVonHand({ hrvMs: "6" }, { hrvMs: "9" }, jetzt)).hrv, false);
    assert.equal(healthVorschlag(healthVonHand({ hrvMs: "12" }, {}, jetzt)).energieNiedrig, false);
    assert.throws(() => healthVonHand({}, normal), /aktuellen Wert/);
    assert.throws(() => healthVonHand({ schlafStd: "350" }, normal), /Schlafdauer/);
    assert.throws(() => healthVonHand({ ruhepuls: "999" }, normal), /Ruhepuls/);
    assert.throws(() => healthVonHand({ hrvMs: "0" }, normal), /HRV/);
    assert.throws(() => healthVonHand({ hrvMs: "1e2" }, normal), /Zahlen/);
    assert.throws(() => healthVonHand(jetztWert, { aktivMinGestern: "1500" }), /Trainingsminuten/);
  });
});
