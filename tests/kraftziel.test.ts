import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { LIB } from "@/lib/exercises";
import {
  aufStufe,
  gespeicherteZiele,
  kraftreihen,
  muskeltrends,
  zielstand,
  zielUebung,
} from "@/lib/kraftziel";
import { phaseState } from "@/lib/periodization";
import { stufeFuerUebung } from "@/lib/active-session";
import type { LoggedSession, SetEntry } from "@/lib/types";
import { TAG_MS } from "@/lib/zeit";

const ortId = "studio";
const exId = "chest_press_machine";
const ex = LIB.find((e) => e.id === exId)!;
const ref = new Date("2026-03-19T13:00:00Z");
const ziel = { kg: 80, wdh: 10, ortId, exId };
const satz = (kg: number, wdh = 10, rir = 2): SetEntry => ({
  weight: String(kg),
  reps: String(wdh),
  rir,
});
const training = (tage: number, kg: number, wdh = 10, rir = 2): LoggedSession => ({
  dayKey: "test",
  dayName: "Studio",
  date: new Date(ref.getTime() - tage * TAG_MS).toISOString(),
  ortId,
  focus: "Kraft",
  exercises: [
    { id: exId, name: ex.name, unit: "Wdh", sets: [satz(kg, wdh, rir), satz(kg, wdh - 1, rir)] },
  ],
});
const reihe = (werte: number[] = [65, 67.5, 70, 72.5, 75]) =>
  werte.map((kg, i) => training((werte.length - 1 - i) * 7 + 2, kg));
const tage = (log: LoggedSession[]) =>
  kraftreihen(log, ortId, new Set([exId]), ref).get(exId) ?? [];
const stand = (log: LoggedSession[]) => zielstand(tage(log), ziel, 2.5, undefined, ref);

describe("Kraftziele pro Übung und Ort", () => {
  test("schätzt die Zeitspanne aus echten Arbeitssätzen ohne 1RM-Hochrechnung", () => {
    const log = reihe();
    const bericht = stand(log.reverse());
    assert.equal(bericht.erreicht, undefined);
    assert.deepEqual(bericht.wochen, [1, 3]);
    assert.deepEqual(
      bericht.marken.map((m) => m.kg),
      [65, 67.5, 70, 72.5, 75],
    );
    assert.equal(bericht.serie.length, 5);
    assert.match(bericht.hinweis, /17\.03\.26/);
  });
  test("bewertet die erste tatsächliche Zielerreichung, Warm-ups und zu wenige Wdh zählen nicht", () => {
    const log = reihe();
    log[0].exercises[0].sets.unshift({ ...satz(90), warmup: true }, satz(85, 7));
    assert.equal(stand(log).erreicht, undefined);
    const erreicht = training(1, 80);
    const bericht = stand([...log, erreicht, training(0, 82.5)]);
    assert.equal(bericht.erreicht?.date, erreicht.date);
    assert.equal(bericht.wochen, undefined);
    assert.match(bericht.hinweis, /Erstmals erreicht/);
  });
  test("vermischt weder Gerät noch Ort, Übungs-ID, Notiz oder Modell", () => {
    const alt = training(21, 100);
    const test = reihe();
    const fremd = { ...alt, ortId: "anderer" };
    const anders = training(0, 100);
    anders.exercises[0].id = "dual_axis_press";
    const ohneOrt = { ...alt, ortId: undefined };
    assert.deepEqual(stand([...test, fremd, anders, ohneOrt]).wochen, [1, 3]);
    const neu = training(0, 77.5);
    neu.exercises[0].modell = "lf:ss-cp";
    assert.equal(stand([...test, neu]).serie.length, 1);
    test.forEach((s) => (s.exercises[0].modell = "lf:ss-cp"));
    neu.exercises[0].note = "Griff gewechselt";
    assert.equal(stand([...test, neu]).serie.length, 1);
  });
  test("zählt Tage einmal und ignoriert Zukunftseinträge", () => {
    const log = reihe().slice(2);
    const bericht = stand([...log, ...log, training(-2, 100)]);
    assert.equal(bericht.serie.length, 3);
    assert.equal(bericht.wochen, undefined);
    assert.equal(bericht.erreicht, undefined);
    assert.equal(
      stand([training(9, 65), training(6, 70), training(4, 72.5), training(1, 75)]).wochen,
      undefined,
    );
  });
  test("schätzt weder bei Stagnation noch bei einer einzelnen Gewichtssteigerung oder fernen Zielen", () => {
    for (const werte of [
      [65, 70, 75, 75, 75],
      [75, 72.5, 70, 67.5],
      [65, 65, 65, 75],
      [10, 12.5, 15, 17.5, 20],
    ]) {
      assert.equal(stand(reihe(werte)).wochen, undefined);
    }
    assert.equal(stand([...reihe(), training(0, 77.5, 10, 0)]).wochen, undefined);
  });
  test("verzichtet nach einer Lücke, Entlastung, Rücken-Reset, Prüfung oder niedrigem Check-in auf Schätzungen", () => {
    const log = reihe();
    const neu = training(0, 85);
    for (const extra of [
      { isDeload: true },
      { isExam: true },
      { isBackReset: true },
      { backTraffic: "red" },
      { readiness: { sleep: 1, energy: 1, back: 1, score: 0.1 } },
    ] satisfies Partial<LoggedSession>[]) {
      const bericht = stand([...log, { ...neu, ...extra }]);
      assert.equal(bericht.wochen, undefined);
      assert.equal(bericht.erreicht, undefined);
    }
    const phase = phaseState({}, log, ref);
    assert.equal(
      zielstand(tage(log), ziel, 2.5, { ...phase, returning: true }, ref).wochen,
      undefined,
    );
    assert.equal(
      zielstand(tage(log), ziel, 2.5, undefined, new Date(ref.getTime() + 18 * TAG_MS)).wochen,
      undefined,
    );
    assert.equal(
      stand([training(40, 65), training(33, 67.5), training(26, 70), training(0, 75)]).wochen,
      undefined,
    );
  });
  test("beachtet die eigene Gewichtsstufe für Hanteln und blendet Hilfsgewichte aus", () => {
    const stufen = { weightStep: 2.5, hantelStep: 1.25 };
    const db = LIB.find((e) => e.id === "bench_db")!;
    assert.equal(aufStufe(81.25, stufeFuerUebung(ex, stufen)), false);
    assert.equal(aufStufe(21.25, stufeFuerUebung(db, stufen)), true);
    assert.equal(aufStufe(NaN, 1.25), false);
    assert.equal(aufStufe(0, 2.5), false);
    assert.equal(aufStufe(-5, 2.5), false);
    assert.equal(zielUebung(LIB.find((e) => e.id === "assisted_chin")!), false);
    assert.equal(zielUebung(LIB.find((e) => e.id === "block_c_lauf")!), false);
    assert.deepEqual(
      gespeicherteZiele({ kraftziele: [ziel, { ...ziel, kg: -1 }, { ...ziel, wdh: 0.5 }] }),
      [ziel],
    );
  });
});

describe("Entwicklung je Hauptmuskel", () => {
  test("trennt anhaltende Fortschritte, Rückgänge und stabile Leistungen", () => {
    const trend = (log: LoggedSession[]) => muskeltrends(log, ortId, [ex], ref)[0];
    assert.equal(trend(reihe()).muskel, "chest");
    assert.equal(trend(reihe()).trend, "plus");
    assert.equal(trend(reihe([70, 70, 70, 70])).trend, "stabil");
    assert.equal(trend(reihe([75, 72.5, 70, 67.5])).trend, "rueckgang");
    assert.equal(trend(reihe([70, 70, 70, 75])), undefined);
    const mehr = reihe([70, 70, 70, 70]);
    for (const s of mehr.slice(2)) s.exercises[0].sets[0].reps = "11";
    assert.equal(trend(mehr).trend, "plus");
  });
  test("kein Plus bei weniger Wiederholungen, deutlich größerem Aufwand oder unzureichender Basis", () => {
    const log = reihe();
    const trend = () => muskeltrends(log, ortId, [ex], ref);
    log[4] = training(0, 75, 8);
    assert.deepEqual(trend(), []);
    log[4] = training(0, 75, 10, 0);
    assert.deepEqual(trend(), []);
    assert.deepEqual(muskeltrends(log.slice(0, 2), ortId, [ex], ref), []);
    assert.deepEqual(muskeltrends(reihe(), "anderer", [ex], ref), []);
  });
});
