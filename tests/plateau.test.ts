import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coachCards, plateauSignals } from "@/lib/advisor";
import { phaseState } from "@/lib/periodization";
import { erkennePlateaus, vergleichstage } from "@/lib/plateau";
import type { LoggedSession, SetEntry } from "@/lib/types";
import { einheit, ex, satz, uebung, warm } from "./helfer";

// Bewusst ein Zeitraum über die Umstellung auf Sommerzeit hinweg.
const ref = new Date(2026, 2, 31, 16);
const ort = { id: "nord", name: "Nord" };
const opts = { ref, ort };
const id = "chest_press_machine";
const katalog = [ex(id), ex("dual_axis_press"), ex("squat_bar"), ex("assisted_dip")];
function datum(alter: number, std = 12) {
  const d = new Date(ref);
  d.setDate(d.getDate() - alter);
  d.setHours(std);
  return d.toISOString();
}
const saetze = (gewicht = 35, wdh = 10, rir = 2) =>
  [warm(15), ...Array.from({ length: 3 }, () => satz(gewicht, wdh, rir))];
function training(alter: number, sets: SetEntry[] = saetze(), mehr: Partial<LoggedSession> = {}) {
  return einheit(0, [uebung(id, sets)], {
    date: datum(alter), ort: ort.name, ortId: ort.id, ...mehr,
  });
}
const tage = [22, 15, 8, 1];
const log = tage.map((t) => training(t));
const mitAbschluss = (s: LoggedSession) => [...log.slice(0, -1), s];

describe("Vergleichbare Arbeitssätze", () => {
  it("vergleicht den Durchschnitt aller Arbeitssätze, auch nach einem Import in anderer Reihenfolge", () => {
    const a = training(1, [warm(80), satz(35, 11, 2), satz(35, 10, 1)]);
    const b = training(20);
    const daten = [a, training(-1), b, training(1, saetze(), { date: "kaputt" })];
    const kopie = structuredClone(daten);
    const messungen = vergleichstage(daten, katalog, opts);
    assert.deepEqual(messungen.map((m) => m.date), [b.date, a.date]);
    assert.equal(messungen[1].saetze, 2);
    assert.equal(messungen[1].gewicht, 35);
    assert.equal(messungen[1].wdh, 10.5);
    assert.equal(messungen[1].rir, 1.5);
    assert.deepEqual(daten, kopie);
  });

  it("lässt unvollständige, gemischte, leichte und unplausible Leistungen weg", () => {
    const faelle = [
      [warm(30), satz(35, 10)], [satz(35, 10), satz(0, 10)], [satz(35, 10), satz(40, 10)],
      [satz(35, 10), satz(35, 10), { weight: "35", reps: "" }],
      [satz(35, 10), satz(35, 10, 2)], [satz(35, 10, 4), satz(35, 10, 2)],
      saetze(NaN), saetze(35, 0), saetze(35, 10, -1),
    ];
    assert.deepEqual(vergleichstage(faelle.map((s, i) => training(i, s)), katalog, opts), []);
    assert.deepEqual(vergleichstage([training(1, [], {
      exercises: [uebung("assisted_dip", saetze())],
    })], katalog, opts), []);
  });

  it("zählt pro Übung und lokalem Kalendertag nur den letzten Eintrag", () => {
    const doppelt = log.flatMap((s, i) => [s, { ...s, date: datum(tage[i], 1) }]);
    assert.deepEqual(vergleichstage(doppelt, katalog, opts), vergleichstage(log, katalog, opts));
    assert.deepEqual(erkennePlateaus(doppelt.slice(2), katalog, opts), []);
  });

  it("trennt Orte ohne Filter ebenfalls und hält Umbenennungen über die Orts-ID zusammen", () => {
    const sued = tage.map((t) => training(t, saetze(70), { ort: "Süd", ortId: "sued" }));
    const gemischt = [...sued, ...log];
    assert.deepEqual(erkennePlateaus(gemischt, katalog, { ref }).map((p) => p.gewicht).sort(), [35, 70]);
    assert.deepEqual(erkennePlateaus(gemischt, katalog, opts).map((p) => p.gewicht), [35]);
    assert.equal(erkennePlateaus(mitAbschluss({ ...log[3], ort: "Alt" }), katalog, opts).length, 1);
    assert.deepEqual(erkennePlateaus(mitAbschluss({ ...log[3], ortId: "sued" }), katalog, opts), []);
    assert.equal(erkennePlateaus(log.map((s) => ({ ...s, ortId: undefined, ort: " NORD " })), katalog, opts).length, 1);
  });
});

describe("Plateau und nächster Schritt", () => {
  it("erkennt eine stabile Serie bei einem oder zwei Terminen pro Woche", () => {
    for (const daten of [log, [18, 15, 11, 8, 4].map((t) => training(t))]) {
      const [p] = erkennePlateaus(daten, katalog, opts);
      assert.equal(p.exId, id);
      assert.equal(p.tage, daten.length);
      assert.equal(p.seit, daten[0].date);
      assert.equal(p.zuletzt, daten[daten.length - 1].date);
      assert.equal(p.verlauf.length, p.tage);
      assert.match(p.grund, /3 Sätze mit 35 kg/);
      assert.match(p.tipp, /eine saubere Wiederholung mehr/);
    }
  });

  it("beendet einen Vergleich bei anderer Last, Satzzahl, Variante oder Hilfsmittelnotiz", () => {
    for (const ende of [
      training(1, saetze(40)), training(1, saetze(30)), training(1, saetze().slice(1, 3)),
      training(1, [], { exercises: [uebung("dual_axis_press", saetze())] }),
      training(1, [], { exercises: [{ ...uebung(id, saetze()), note: "Griff geändert" }] }),
    ]) assert.deepEqual(erkennePlateaus(mitAbschluss(ende), katalog, opts), []);
    const notiert = log.map((s, i) => ({
      ...s, exercises: [{ ...s.exercises[0], note: i === 1 ? " SITZ  3 " : "Sitz 3" }],
    }));
    assert.equal(erkennePlateaus(notiert, katalog, opts).length, 1);
  });

  it("anerkennt Fortschritt auch bei gleicher Bestleistung, mehr Reserve oder einem besseren letzten Satz", () => {
    const start = [satz(35, 10, 1), satz(35, 9, 1)];
    for (const ende of [satz(35, 10, 1), satz(35, 9, 2)]) {
      const daten = tage.map((t) => training(t, t === 1 ? [start[0], ende] : start));
      assert.deepEqual(erkennePlateaus(daten, katalog, opts), []);
    }
  });

  it("unterdrückt Hinweise bei kurzen Serien, Lücken, Wiedereinstieg und starkem Leistungsabfall", () => {
    for (const abstand of [[9, 6, 3, 0], [24, 13, 7, 1], [29, 22, 15, 8], [32, 25, 18, 0]]) {
      assert.deepEqual(erkennePlateaus(abstand.map((t) => training(t)), katalog, opts), []);
    }
    assert.deepEqual(erkennePlateaus(mitAbschluss(training(1, saetze(35, 7))), katalog, opts), []);
    const phase = phaseState({}, log, ref);
    for (const status of [{ returning: true }, { due: true }, { phase: "entlastung" as const }]) {
      assert.deepEqual(erkennePlateaus(log, katalog, { ...opts, phase: { ...phase, ...status } }), []);
    }
  });

  it("unterbricht eine Serie an bewusst leichteren Tagen und bei schlechter Tagesform", () => {
    for (const extra of [
      { isDeload: true }, { isExam: true }, { isBackReset: true }, { backTraffic: "yellow" },
      { backTraffic: "red" }, { readiness: { score: 0.1, back: 1, sleep: 1, energy: 1 } },
    ] satisfies Partial<LoggedSession>[]) {
      assert.deepEqual(erkennePlateaus([...log, training(3, saetze(), extra)], katalog, opts), []);
    }
    const andere = training(3, [], { isDeload: true, exercises: [uebung("squat_bar", saetze())] });
    assert.deepEqual(erkennePlateaus([...log, andere], katalog, opts), []);
    assert.deepEqual(erkennePlateaus([...log, training(0, saetze(35, 10, 3))], katalog, opts), []);
  });

  it("empfiehlt abhängig von Anstrengung und Erholung verschiedene nächste Schritte", () => {
    const ohne = tage.map((t) => training(t, [satz(35, 10), satz(35, 10)]));
    const schwer = tage.map((t) => training(t, saetze(35, 10, 0)));
    const oben = tage.map((t) => training(t, saetze(35, 12, 2)));
    assert.match(erkennePlateaus(ohne, katalog, opts)[0].tipp, /Notiere/);
    assert.match(erkennePlateaus(schwer, katalog, opts)[0].tipp, /Satzpause/);
    assert.match(erkennePlateaus(oben, katalog, opts)[0].tipp, /kleinste höhere Stufe/);
    for (const m of ["chest", "triceps"] as const)
      assert.match(erkennePlateaus(log, katalog, { ...opts, geschont: [m] })[0].tipp, /Erholung/);
  });

  it("meldet nur aktive Übungen und empfiehlt keinen automatischen Zusatzsatz", () => {
    assert.deepEqual(plateauSignals(log, katalog, { ...opts, disabled: [id] }), []);
    assert.deepEqual(erkennePlateaus(log, [], opts), []);
    const cards = coachCards({
      log, allLib: katalog, settings: { timeBudgetMin: 30, autoregOn: true },
      phase: phaseState({}, log, ref), plateaus: erkennePlateaus(log, katalog, opts),
      seeDoctor: false, cardio: [], body: [], muscleVolumes: [],
    });
    assert.deepEqual(cards.filter((c) => c.kind === "plateau"), plateauSignals(log, katalog, opts));
    assert.equal(cards.some((c) => c.kind === "volume-bump"), false);
  });
});
