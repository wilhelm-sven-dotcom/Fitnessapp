import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BEINE, muskelErholung, schontMuskeln, type ErholungsWahl } from "@/lib/erholung";
import { LIB } from "@/lib/exercises";
import type { CardioSession, LoggedSession } from "@/lib/types";
import { MUSCLE_ORDER } from "@/lib/volume";
import { einheit, ex, satz, uebung, warm } from "./helfer";

const jetzt = new Date("2026-03-30T12:00:00Z");
const vor = (stunden: number) => new Date(jetzt.getTime() - stunden * 3_600_000).toISOString();
function kraft(stunden: number, anzahl: number, rir?: number, id = "leg_press") {
  const saetze = Array.from({ length: anzahl }, () => satz(40, 10, rir));
  return einheit(0, [uebung(id, saetze)], { date: vor(stunden) });
}
function ausdauer(stunden: number, mehr: Partial<CardioSession> = {}): CardioSession {
  return {
    id: vor(stunden), source: "manual", sport: "run", date: vor(stunden),
    durationSec: 1200, intensity: "hard", ...mehr,
  };
}
function erholung(log: LoggedSession[], cardio: CardioSession[] = [], wahl: ErholungsWahl = {}) {
  return muskelErholung(log, LIB, cardio, wahl, jetzt);
}

describe("Muskelerholung", () => {
  it("zeigt auch ohne Vorgeschichte alle Muskeln und schont keinen automatisch", () => {
    const e = erholung([]);
    assert.deepEqual(e.muskeln.map(m => m.muscle), MUSCLE_ORDER);
    assert.deepEqual(e.schonen, []);
    assert.ok(e.muskeln.every(m => !m.automatisch && !m.grund));
  });

  it("ignoriert Aufwärmen, ungültige Einträge, unbekannte Übungen und Daten in der Zukunft", () => {
    const training = einheit(0, [
      uebung("leg_press", [
        warm(10), warm(20), satz(40, 0), satz(40, -1), satz(40, NaN),
        { weight: "40", reps: "" }, satz(40, 10, 4),
      ]),
      { ...uebung("leg_press", [satz(80, 8, 0)]), id: "geloescht" },
    ], { date: vor(2) });
    const log = [kraft(-1, 4), training, { ...kraft(1, 4), date: "?" }];
    const vorher = structuredClone(log);
    const e = erholung(log);
    assert.deepEqual(e.schonen, []);
    assert.equal(e.muskeln.find(m => m.muscle === "quads")?.grund, "1 Satz · zuletzt vor 2 Std.");
    assert.deepEqual(log, vorher);
  });

  it("gewichtet die Reserve und lässt die Belastung von 24 bis 72 Stunden nach", () => {
    assert.deepEqual(erholung([kraft(1, 2, 0)]).schonen, []);
    assert.deepEqual(erholung([kraft(1, 3, 3)]).schonen, []);
    assert.deepEqual(erholung([kraft(24, 3)]).schonen, ["quads"]);
    assert.deepEqual(erholung([kraft(30, 3, 2)]).schonen, []);
    assert.deepEqual(erholung([kraft(30, 3, 1)]).schonen, ["quads"]);
    assert.deepEqual(erholung([kraft(48, 6)]).schonen, ["quads"]);
    assert.ok(erholung([kraft(72, 10, 0)]).muskeln.every(m => !m.grund));
  });

  it("addiert mehrere Einheiten und zählt mitarbeitende Muskeln halb", () => {
    const neu = kraft(3, 3, 1, "chest_press_machine");
    const alt = kraft(20, 3, 2, "chest_press_machine");
    assert.deepEqual(erholung([neu]).schonen, ["chest"]);
    const e = erholung([neu, alt]);
    assert.deepEqual(e.schonen, ["chest", "triceps"]);
    assert.deepEqual(e, erholung([alt, neu]));
    assert.match(e.muskeln.find(m => m.muscle === "triceps")!.grund, /6 indirekt · 3 schwer · zuletzt vor 3 Std/);
  });

  it("nutzt bei Halteübungen die Intensität und zählt Zeitblöcke nie als Kraftsätze", () => {
    function halten(intensity: number) {
      const saetze = Array.from({ length: 3 }, () => ({ ...satz("", 30), intensity }));
      return einheit(0, [uebung("plank", saetze), uebung("block_bike", saetze)], { date: vor(30) });
    }
    assert.deepEqual(erholung([halten(2)]).schonen, []);
    assert.deepEqual(erholung([halten(5)]).schonen, ["core"]);
  });

  it("berücksichtigt nur intensive Bein-Ausdauer ab 20 Minuten in den letzten 24 Stunden", () => {
    const andere = [
      ausdauer(-2), ausdauer(24), ausdauer(1, { intensity: "moderate" }),
      ausdauer(2, { durationSec: 1199 }), ausdauer(2, { sport: "other" }),
      ausdauer(2, { sport: undefined, source: "strava" }),
    ];
    assert.deepEqual(erholung([], andere).schonen, []);
    for (const sport of ["run", "ride", "interval"] as const) {
      assert.deepEqual(new Set(erholung([], [ausdauer(23, { sport })]).schonen), new Set(BEINE));
    }
    const rad = ausdauer(4, { source: "peloton", sport: undefined });
    const e = erholung([], [...andere, rad, rad, ausdauer(8)]);
    assert.deepEqual(new Set(e.schonen), new Set(BEINE));
    assert.equal(e.muskeln.find(m => m.muscle === "calves")?.grund, "Rad · 20 Min. intensiv · vor 4 Std.");
  });

  it("lässt sich pro Muskel überstimmen und verwirft ungültige Angaben", () => {
    const wahl = Object.freeze({ quads: "bereit", chest: "schonen", biceps: "?" }) as unknown as ErholungsWahl;
    const e = erholung([kraft(1, 3)], [], wahl);
    assert.deepEqual(e.schonen, ["chest"]);
    assert.deepEqual(e.bereit, ["quads"]);
    assert.deepEqual(e.wahl, { chest: "schonen", quads: "bereit" });
    assert.ok(e.muskeln.find(m => m.muscle === "quads")?.automatisch);
    assert.deepEqual(erholung([kraft(1, 3)]).schonen, ["quads"]);
  });
});

describe("Übungen für geschonte Muskeln", () => {
  it("prüft Hauptmuskel und Nebenmuskel und lässt unbelastete Bereiche zu", () => {
    assert.equal(schontMuskeln(ex("leg_press"), ["quads"]), false);
    assert.equal(schontMuskeln(ex("leg_press"), ["glutes"]), false);
    assert.equal(schontMuskeln(ex("chest_press_machine"), BEINE), true);
    assert.equal(schontMuskeln(ex("chest_press_machine"), ["triceps"]), false);
    assert.equal(schontMuskeln(ex("plank"), ["core"]), false);
    assert.equal(schontMuskeln(ex("leg_press")), true);
  });

  it("schont die Beine auch bei Ausdauergeräten mit anderem Hauptmuskel", () => {
    for (const geraet of ["bike", "c_lauf", "c_cross", "c_arc", "c_treppe", "c_rudern"]) {
      assert.equal(schontMuskeln(ex("block_" + geraet), ["calves"]), false, geraet);
    }
    assert.equal(schontMuskeln(ex("block_c_armrad"), BEINE), true);
    assert.equal(schontMuskeln(ex("block_c_armrad"), ["shoulders"]), false);
  });
});
