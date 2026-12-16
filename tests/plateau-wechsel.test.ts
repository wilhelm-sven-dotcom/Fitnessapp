import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { hasFuer } from "@/lib/orte";
import { erkennePlateaus } from "@/lib/plateau";
import { plateauWechsel } from "@/lib/plateau-wechsel";
import type { DailySession } from "@/lib/session-model";
import { einheit, ex, hasStudio, satz, uebung } from "./helfer";

const ref = new Date(2026, 2, 31, 16);
const alt = "chest_press_machine", neu = "dual_axis_press";
const katalog = [ex(alt), ex("seated_dip"), ex("pec_deck"), ex(neu)];
const datum = (tage: number) => new Date(2026, 2, 31 - tage, 12).toISOString();
const tage = [28, 23, 18, 13, 8, 3];
const verlauf = (alter = tage, rir: number | null = 2, reps = 10) =>
  alter.map(t => einheit(0, [uebung(alt, [satz(35, reps, rir ?? undefined), satz(35, reps, rir ?? undefined)])],
    { date: datum(t), ortId: "studio" }));
const log = verlauf();
const [p] = erkennePlateaus(log, katalog, { ref });
const slot = { id: "i1", exerciseId: alt, sets: 2, repLow: 8, repHigh: 12, why: "", intro: "" };
const basis: DailySession = {
  id: "heute", date: "2026-03-31", name: "Kraft", focus: "", briefing: "", source: "atlas",
  createdAt: datum(0), schemaVersion: 1, items: [slot, { ...slot, id: "i2", exerciseId: "leg_press" }],
};
const wechsel = (plan = basis, disabled: string[] = [], original = basis) =>
  plateauWechsel(original, plan, [p], katalog, hasStudio, disabled, [], ref);

describe("Plateau und Übungswechsel", () => {
  it("verlangt sechs vergleichbare Tage über mindestens drei Wochen mit Reserve", () => {
    assert.equal(p.wechselSinnvoll, true);
    assert.equal(p.tage, 6);
    assert.equal(p.seit, datum(28));
    for (const daten of [log.slice(1), verlauf([21, 17, 14, 11, 8, 3]), verlauf(tage, null),
      verlauf(tage, 1), verlauf(tage, 0), verlauf(tage, 2, 12), verlauf(tage, 2, 6),
      [{ ...log[0], isDeload: true }, ...log.slice(1)],
      [verlauf(tage, 2, 8)[0], ...log.slice(1)]]) {
      const [kurz] = erkennePlateaus(daten, katalog, { ref });
      assert.ok(kurz && !kurz.wechselSinnvoll);
      assert.equal(kurz.tage, daten[0].date === datum(21) ? 5 : 4);
    }
    const [schonen] = erkennePlateaus(log, katalog, { ref, geschont: ["triceps"] });
    assert.ok(!schonen.wechselSinnvoll);
  });

  it("tauscht nur den Slot im Basisplan und behält Tagesform, Protokoll und andere Übungen getrennt", () => {
    const original = { ...basis, supersatz: ["i1", "i2"] as [string, string] };
    const plan = { ...original, items: [{ ...slot, sets: 3 }] };
    const vorher = structuredClone({ original, plan, log });
    const v = wechsel(plan, [], original)!;
    assert.equal(v.alternative.id, neu);
    assert.equal(v.neu.edited, true);
    assert.equal(v.neu.supersatz, undefined);
    assert.deepEqual(v.neu.items.map(i => [i.id, i.exerciseId, i.sets]), [["i1", neu, 2], ["i2", "leg_press", 2]]);
    assert.equal(v.neu.items[0].intro, ex(neu).cue);
    assert.deepEqual({ original, plan, log }, vorher);
  });

  it("respektiert Modelle, Schonung, Verletzungen und andere Plateaus", () => {
    const nurAlt = hasFuer({ equip: ["lf:ss-cp"], nurLifeFitness: true, nurGeraete: true });
    assert.equal(plateauWechsel(basis, basis, [p], katalog, nurAlt, [], [], ref), undefined);
    assert.equal(plateauWechsel(basis, basis, [p], katalog, hasStudio, [], ["handgelenk"], ref), undefined);
    assert.equal(wechsel(basis, [alt]), undefined);
    assert.equal(wechsel(basis, [neu, "pec_deck"]), undefined);
    const alle = [p, { ...p, exId: neu }, { ...p, exId: "pec_deck" }];
    assert.equal(plateauWechsel(basis, basis, alle, katalog, hasStudio, [], [], ref), undefined);
  });

  it("verhindert doppelte Bewegungen auch bei ausgeblendeten Übungen und sperrt überholte Pläne", () => {
    const belegt = { ...basis, items: [slot, { ...slot, id: "i2", exerciseId: "cable_fly" }] };
    assert.equal(wechsel(basis, [neu], belegt), undefined);
    for (const plan of [{ ...basis, id: "alt" }, { ...basis, date: "2026-03-30" },
      { ...basis, items: [] }, { ...basis, completedAt: datum(0) },
      { ...basis, variant: "exam" as const }, { ...basis, variant: "reset" as const }]) {
      assert.equal(wechsel(plan), undefined);
    }
  });
});
