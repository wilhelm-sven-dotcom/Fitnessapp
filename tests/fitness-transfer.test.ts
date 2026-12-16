import test from "node:test";
import assert from "node:assert/strict";
import { fitnessJson, fitnessKurzbefehl, fitnessZeit } from "../lib/fitness-transfer";
import type { LoggedSession } from "../lib/types";

const start = "2026-03-19T23:37:10.345+01:00";
const session: LoggedSession = {
  date: start, endedAt: "2026-03-20T00:19:41.345+01:00", durationMin: 43, estimatedMin: 55,
  dayKey: "test", dayName: "Privat", focus: "Kraft", ort: "Privat", note: "Privat",
  exercises: [{ id: "p", name: "Privat", unit: "Wdh", sets: [{ reps: "10", weight: "85" }] }],
  backTraffic: "yellow", readiness: { sleep: 1, energy: 1, back: 1, score: 0.1 },
};
const jetzt = Date.parse("2026-03-21T11:00:00Z");
const berechne = (d: Partial<LoggedSession>) => fitnessZeit({ ...session, ...d }, jetzt);

test("Krafttraining über Mitternacht mit tatsächlichem Ende und sekündlicher Dauer", () => {
  assert.deepEqual(berechne({}), {
    start: "2026-03-19T22:37:10.345Z",
    ende: "2026-03-19T23:19:41.345Z",
    dauerSek: 42 * 60 + 31,
    gerundet: false,
  });
  const wechsel = fitnessZeit({ ...session,
    date: "2026-10-25T02:25:00+02:00", endedAt: "2026-10-25T02:08:00+01:00" },
    Date.parse("2026-10-26T00:00:00Z"));
  assert.equal(wechsel?.dauerSek, 43 * 60);
});

test("Alte Dauer als gerundet markieren, nie die geschätzte Plandauer übernehmen", () => {
  const alt = berechne({ endedAt: undefined });
  assert.equal(alt?.gerundet, true);
  assert.equal(alt?.dauerSek, 43 * 60);
  assert.equal(alt?.ende, "2026-03-19T23:20:10.345Z");
  assert.equal(berechne({ durationMin: undefined, endedAt: undefined }), null);
});

test("Keine Übergabe bei fehlender Uhrzeit, inkonsistenten oder zukünftigen Daten", () => {
  for (const date of ["falsch", "2026-02-31T12:23:00Z", "2026-03-19", "2026-03-19T22:37:10"]) {
    assert.equal(berechne({ date, endedAt: undefined }), null);
  }
  for (const durationMin of [0, -3, 5, 43.1, 362, NaN, Infinity, undefined]) {
    assert.equal(berechne({ durationMin }), null);
  }
  assert.equal(berechne({ endedAt: "unbekannt" }), null);
  assert.equal(berechne({ endedAt: start, durationMin: 1 }), null);
  assert.equal(berechne({ endedAt: "2026-03-19T22:00:00Z" }), null);
  assert.equal(fitnessZeit(session, Date.parse(start)), null);
});

test("Nur tatsächliche Arbeitssätze, kein reines Cardio, Aufwärmen oder Leerstand", () => {
  const s = session.exercises[0];
  assert.equal(berechne({ exercises: [] }), null);
  assert.equal(berechne({ exercises: [{ ...s, unit: "Min" }] }), null);
  assert.equal(berechne({ exercises: [{ ...s, sets: [{ weight: "50", reps: "" },
    { weight: "20", reps: "5", warmup: true }] }] }), null);
  assert.ok(berechne({ exercises: [{ ...s, unit: "Sek" }] }));
});

test("Lokales JSON und Apple-Kurzbefehl geben nur die freigegebenen Zeitfelder weiter", () => {
  const zeit = berechne({});
  assert.ok(zeit);
  const privat = { ...zeit, session, notiz: "Privat" };
  const url = new URL(fitnessKurzbefehl(privat));
  assert.equal(url.protocol, "shortcuts:");
  assert.equal(url.host, "run-shortcut");
  assert.deepEqual(Array.from(url.searchParams.keys()), ["name", "input", "text"]);
  assert.equal(url.searchParams.get("name"), "Spotter Training");
  assert.equal(url.searchParams.get("input"), "text");
  assert.equal(url.searchParams.get("text"), fitnessJson(privat));
  assert.deepEqual(JSON.parse(fitnessJson(privat)), zeit);
  assert.doesNotMatch(url.href, /Privat|backTraffic|readiness|session|weight/);
});
