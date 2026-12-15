import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { homeChips } from "@/lib/coaching";
import { weeklySetCount, weeklySetStats } from "@/lib/set-plan";
import { weeklyStreak } from "@/lib/stats";
import { WOCHENZIEL } from "@/lib/training-science";
import type { LoggedSession } from "@/lib/types";
import { krafttageDerWoche, wochenverlauf, wochenziel } from "@/lib/wochenziel";
import { weekStartMon } from "@/lib/zeit";
import { einheit, satz, uebung, warm } from "./helfer";

// Ortszeit direkt nach der Umstellung auf Sommerzeit in Deutschland.
const jetzt = new Date(2026, 3, 5, 19);
function datum(woche: number, tag: number, stunde = 9) {
  const d = weekStartMon(jetzt);
  d.setDate(d.getDate() - 7 * woche + tag);
  d.setHours(stunde);
  return d.toISOString();
}

function kraft(woche: number, tag: number, extra: Partial<LoggedSession> = {}) {
  return einheit(0, [uebung("leg_press", [warm(15), satz(50, 10), satz(50, 10)])], {
    date: datum(woche, tag),
    ...extra,
  });
}

// Trainingstage nach Woche, beginnend mit der aktuellen Woche.
function wochen(...tage: number[]) {
  return tage.flatMap((n, w) => Array.from({ length: n }, (_, i) => kraft(w, i))).reverse();
}

describe("Wochenziel nach persönlichem Rhythmus", () => {
  it("passt das Startziel ab zwei abgeschlossenen aktiven Wochen an", () => {
    assert.equal(wochenziel([], jetzt).ziel, WOCHENZIEL);
    assert.equal(wochenziel(wochen(1, 1), jetzt).ziel, WOCHENZIEL);
    assert.equal(wochenziel(wochen(1, 1, 1), jetzt).ziel, 1);
  });

  it("dämpft Ausreißer, berücksichtigt genau vier Vorwochen und begrenzt das Ziel auf sechs", () => {
    for (const [verlauf, ziel] of [
      [[2, 2, 7, 2], 2],
      [[2, 0, 2, 4], 2],
      [[1, 1, 1, 1], 1],
      [[1, 6], 1],
      [[1, 2, 1, 2], 2],
      [[4, 4, 0, 4], 4],
      [[5, 5, 5], 5],
      [[7, 7, 7, 7], 6],
    ] as const) {
      assert.equal(wochenziel(wochen(0, ...verlauf), jetzt).ziel, ziel);
    }
    assert.equal(wochenziel(wochen(0, 2, 2, 2, 6, 6, 6, 6), jetzt).ziel, 2);
  });

  it("hält das Ziel von Montag bis Sonntag stabil, auch wenn bereits mehr trainiert wurde", () => {
    const log = wochen(5, 2, 2, 2, 2);
    const montag = wochenziel(log, weekStartMon(jetzt));
    const sonntag = wochenziel(log, jetzt);
    assert.equal(montag.anzahl, 0);
    assert.equal(montag.ziel, 2);
    assert.equal(sonntag.anzahl, 5);
    assert.equal(sonntag.ziel, montag.ziel);
    assert.ok(
      homeChips({ daysAgo: 0, weekCount: 2, weekTarget: 2 }).some((c) => c.tone === "emerald"),
    );
    assert.deepEqual(homeChips({ daysAgo: 0, weekCount: 3, weekTarget: 4 }), []);
  });

  it("zählt Arbeitssätze und Haltezeit, jedoch weder Minutenblöcke noch leere und künftige Einträge", () => {
    const log = [
      kraft(0, 0),
      kraft(0, 0, { date: datum(0, 0, 23) }),
      kraft(0, 1, { exercises: [] }),
      kraft(0, 2, { exercises: [uebung("leg_press", [warm(20), satz(20, 0), satz(20, -2)])] }),
      kraft(0, 3, { exercises: [{ id: "rad", name: "Rad", unit: "Min", sets: [satz(0, 15)] }] }),
      kraft(0, 4, {
        exercises: [{ id: "plank", name: "Stütz", unit: "Sek", sets: [satz("", 30)] }],
      }),
      kraft(0, 5, { date: "ungültig" }),
      kraft(0, 6, { date: datum(0, 6, 22) }),
    ];
    const w = wochenziel(log, jetzt);
    assert.equal(w.anzahl, 2);
    assert.equal(w.saetze, 5);
    assert.deepEqual(w.tage, [true, false, false, false, true, false, false]);
    assert.equal(weeklySetStats(log, jetzt).collected, 5);
    assert.equal(krafttageDerWoche(log, weekStartMon(jetzt)), 3);
    assert.equal(weeklySetCount(log, weekStartMon(jetzt)), 7);
  });

  it("belässt einen späten Sonntag vor dem Wochenanfang und zählt den Montag ab Mitternacht", () => {
    const montag = weekStartMon(jetzt);
    const sonntag = new Date(montag.getTime() - 1);
    const log = [
      kraft(0, 0, { date: sonntag.toISOString() }),
      kraft(0, 0, { date: montag.toISOString() }),
    ];
    const [aktuell, vorher] = wochenverlauf(log, montag, 2);
    assert.equal(aktuell.anzahl, 1);
    assert.equal(aktuell.tage[0], true);
    assert.equal(vorher.anzahl, 1);
    assert.equal(vorher.tage[6], true);
  });

  it("wertet leichte und Testtage als erledigt, ohne sie zur gewöhnlichen Dosis zu machen", () => {
    const log = wochen(0, 2, 2, 2, 2);
    for (let w = 0; w <= 4; w++) {
      log.push(
        kraft(w, 2, { isDeload: true }),
        kraft(w, 3, { isBackReset: true }),
        kraft(w, 4, { isExam: true }),
      );
    }
    const w = wochenziel(log, jetzt);
    assert.equal(w.ziel, 2);
    assert.equal(w.anzahl, 3);
    assert.deepEqual(weeklySetStats(log, jetzt), { collected: 6, target: 4, pct: 1 });
  });

  it("plant nach zwei ausgefallenen Wochen behutsam und nutzt dann den neuen Rhythmus", () => {
    for (const log of [wochen(0, 0, 0, 4, 4), [kraft(26, 3)]]) {
      const w = wochenziel(log, jetzt);
      assert.equal(w.ziel, 1);
      assert.match(w.grund, /Pause/);
      assert.equal(weeklySetStats(log, jetzt).target, 6);
    }
    assert.equal(wochenziel(wochen(1, 4, 0, 0, 4), jetzt).ziel, 2);
    assert.equal(wochenziel(wochen(1, 3, 3, 0, 0, 4), jetzt).ziel, 3);
    assert.equal(wochenziel(wochen(1, 0, 4, 4, 4), jetzt).ziel, 4);
  });

  it("bewertet die Serie nach dem jeweiligen Ziel und lässt eine angefangene Woche offen", () => {
    const log = wochen(1, 2, 2, 2, 2);
    const verlauf = wochenverlauf(log, jetzt, 5);
    assert.deepEqual(
      verlauf.map((w) => w.ziel),
      [2, 2, 2, 3, 3],
    );
    assert.equal(weeklyStreak(log, jetzt), 2);
    assert.equal(weeklyStreak([...log, kraft(0, 1)], jetzt), 3);
    assert.equal(weeklyStreak([...log, kraft(0, 0)], jetzt), 2);
    assert.equal(weeklyStreak(wochen(1, 0, 2, 2, 2), jetzt), 0);
  });
});
