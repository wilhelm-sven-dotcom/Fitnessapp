import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { monateMitTraining, monatscheck, monatscheckKurz } from "@/lib/monatscheck";
import { phaseState } from "@/lib/periodization";
import type { LoggedSession } from "@/lib/types";
import { einheit, ex, satz, uebung, warm } from "./helfer";

const katalog = [ex("leg_press"), ex("linear_leg_press"), ex("assisted_chin")];
const stichtag = new Date(2026, 2, 30, 12);
const datum = (tag: number, stunde = 10) => new Date(2026, 2, tag, stunde).toISOString();
function kraft(tag: number, kg = 80, wdh = 10, rir = 2, extra: Partial<LoggedSession> = {}) {
  const arbeit = Array.from({ length: 3 }, () => satz(kg, wdh, rir));
  return einheit(0, [uebung("leg_press", [warm(15), ...arbeit])], {
    date: datum(tag), ort: "Studio", ortId: "ort1", ...extra,
  });
}
const check = (log: LoggedSession[]) => monatscheck(log, katalog, stichtag, stichtag);

describe("Monatscheck", () => {
  it("bietet aktuelle und gespeicherte Monate nach Ortszeit an und lässt die Zukunft weg", () => {
    const alt = new Date(2025, 11, 31, 23, 55);
    const log = [
      kraft(0), kraft(1), kraft(1), kraft(32), { ...kraft(1), date: "ungültig" },
      { ...kraft(1), date: alt.toISOString() },
    ];
    assert.deepEqual(monateMitTraining(log, stichtag), [
      new Date(2026, 2, 1), new Date(2026, 1, 1), new Date(2025, 11, 1),
    ]);
    assert.equal(check(log).monat, "März 2026");
    const dezember = monatscheck(log, katalog, alt, stichtag);
    assert.equal(dezember.laufend, false);
    assert.deepEqual(dezember.krafttage, [31]);
    assert.equal(monatscheck(log, katalog, new Date(2024, 1, 1), stichtag).tageImMonat, 29);
  });

  it("zählt Krafttage einmal und reguläre Sätze einzeln, auch bei Zeitumstellung", () => {
    const log = [
      kraft(0), kraft(1), kraft(29), { ...kraft(29), date: datum(29, 23) },
      { ...kraft(30), date: datum(30, 0) }, { ...kraft(30), date: datum(30, 13) },
      { ...kraft(2), isBackReset: true }, { ...kraft(3), isExam: true },
      { ...kraft(4), isDeload: true }, { ...kraft(5), date: "ungültig" },
      { ...kraft(6), exercises: [uebung("leg_press", [warm(40), satz(50, 0)])] },
      { ...kraft(7), exercises: [{ id: "rad", unit: "Min" as const, name: "Rad", sets: [satz(0, 20)] }] },
    ];
    const bericht = check(log);
    assert.deepEqual(bericht.krafttage, [1, 29, 30]);
    assert.equal(bericht.saetze, 12);
    assert.equal(bericht.vergleiche[0].tage, 3);
    assert.equal(bericht.laufend, true);
  });

  it("erkennt mehr Last oder mehr Wiederholungen erst bei wiederholtem Fortschritt", () => {
    const [kg] = check([
      kraft(8, 81.25), kraft(2), kraft(15, 30, 5, 3, { isDeload: true }),
      kraft(10, 81.25), kraft(16, 120, 3, 0, { isExam: true }),
    ]).vergleiche;
    assert.equal(kg.befund, "fortschritt");
    assert.equal(kg.start, "80 kg × 10");
    assert.equal(kg.ende, "81,25 kg × 10");
    assert.match(kg.grund, /\+1,25 kg/);
    const [mehr] = check([kraft(3), kraft(7, 80, 11), kraft(11, 80, 12)]).vergleiche;
    assert.equal(mehr.befund, "fortschritt");
    assert.match(mehr.grund, /\+2 Wdh/);
    assert.equal(check([kraft(3), kraft(7), kraft(11, 80, 12)]).vergleiche[0].befund, "offen");
  });

  it("wertet weder geringere Reserve noch schwerere Last mit weniger Wiederholungen als Plus", () => {
    assert.equal(check([kraft(3), kraft(7, 80, 11, 0), kraft(11, 80, 12, 0)]).vergleiche[0].befund, "offen");
    assert.equal(check([kraft(3), kraft(7, 90, 8), kraft(11, 90, 9)]).vergleiche[0].befund, "offen");
  });

  it("empfiehlt Erholung nur bei wiederholt schwächeren Tagen am Limit", () => {
    const [befund] = check([kraft(18), kraft(21, 80, 9, 1), kraft(25, 80, 8, 0)]).vergleiche;
    assert.equal(befund.befund, "erholung");
    assert.match(befund.tipp, /Pause/);
    assert.equal(check([kraft(18), kraft(21), kraft(25, 80, 8, 0)]).vergleiche[0].befund, "offen");
    assert.equal(check([kraft(18), kraft(21, 80, 9), kraft(25, 80, 8)]).vergleiche[0].befund, "offen");
  });

  it("bestätigt frühere Fortschritte, ohne in der Entlastung zur normalen Last aufzufordern", () => {
    const log = [kraft(8), kraft(15, 85), kraft(22, 85), { ...kraft(29, 50), isDeload: true }];
    const phase = phaseState({ lastDeloadDate: datum(29) }, log, stichtag);
    const [vergleich] = monatscheck(log, katalog, stichtag, stichtag, phase).vergleiche;
    assert.equal(vergleich.befund, "fortschritt");
    assert.match(vergleich.ende, /85 kg/);
    assert.match(vergleich.tipp, /erholt/);
    assert.doesNotMatch(vergleich.tipp, /85 kg/);
  });

  it("trennt Varianten, Orte, geänderte Hilfsmittel und Satzanzahlen", () => {
    const woanders = { ...kraft(6, 90), ortId: "ort2" };
    const andereMaschine = { ...kraft(8), exercises: [uebung("linear_leg_press", [satz(100, 10), satz(100, 10)])] };
    const werte = check([kraft(1), woanders, andereMaschine]).vergleiche;
    assert.equal(werte.length, 3);
    assert.ok(werte.every((v) => v.befund === "offen" && v.tage === 1));
    const a = kraft(7, 85);
    a.exercises[0].note = "Band";
    assert.equal(check([kraft(1), a, kraft(11, 85)]).vergleiche[0].tage, 1);
    const b = kraft(10, 85);
    b.exercises[0].sets.pop();
    assert.equal(check([kraft(1), kraft(7, 85), b]).vergleiche[0].tage, 1);
    const c = { ...kraft(11, 85), ort: "Neuer Name" };
    assert.equal(check([kraft(1), kraft(7, 85), c]).vergleiche[0].befund, "fortschritt");
  });

  it("bewertet einzelne, gemischte, unvollständige oder unterstützte Sätze nicht", () => {
    const log: LoggedSession[] = [
      { ...kraft(1), exercises: [uebung("leg_press", [satz(80, 10)])] },
      { ...kraft(5), exercises: [uebung("leg_press", [satz(80, 10), satz(90, 10)])] },
      { ...kraft(8), exercises: [uebung("leg_press", [satz(80, 10), satz("", 10)])] },
      { ...kraft(11), exercises: [uebung("assisted_chin", [satz(40, 10), satz(40, 10)])] },
      { ...kraft(13), readiness: { sleep: 1, energy: 1, back: 1, score: 0 } },
      { ...kraft(15), backTraffic: "red" as const },
    ];
    assert.deepEqual(check(log).vergleiche, []);
    assert.match(monatscheckKurz(log, katalog, stichtag), /kein belastbarer Übungstrend/);
  });

  it("beurteilt ein damaliges Plateau bis zum Monatsende und trennt frühere Steigerungen", () => {
    const log = [kraft(1, 75), ...[10, 15, 20, 25].map((t) => kraft(t)), kraft(32, 90)];
    const spaeter = new Date(2026, 4, 1);
    const [v] = monatscheck(log, katalog, stichtag, spaeter).vergleiche;
    assert.equal(v.befund, "plateau");
    assert.equal(v.tage, 4);
    assert.equal(v.start, "80 kg × 10");
    assert.equal(v.von, "10.03.");
    const entlastung = phaseState({ lastDeloadDate: datum(29) }, log, stichtag);
    assert.doesNotMatch(monatscheckKurz(log, katalog, stichtag, entlastung), /Plateau/);
  });

  it("fasst den laufenden Monat für ATLAS ohne Ortsnamen oder Notizen zusammen", () => {
    const log = [kraft(3), kraft(8, 85), kraft(12, 85)];
    for (const s of log) s.exercises[0].note = "Privat";
    const kurz = monatscheckKurz(log, katalog, stichtag);
    assert.match(kurz, /Monatscheck März 2026 · 3 Krafttage · 9 Arbeitssätze/);
    assert.match(kurz, /Fortschritt · Beinpresse/);
    assert.doesNotMatch(kurz, /Privat|Studio|ort1/);
  });
});
