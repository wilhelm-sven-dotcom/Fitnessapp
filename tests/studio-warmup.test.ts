import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { LIB, STUDIO_EQUIP } from "@/lib/exercises";
import { hatBewegung } from "@/lib/bewegung";
import { hasFuer } from "@/lib/orte";
import type { PlannedExercise } from "@/lib/session-model";
import type { EquipKey } from "@/lib/types";
import { warmupFor, type WarmupOpts } from "@/lib/warmup";
import { hasZuhause } from "./helfer";

const plan = (...ids: string[]): PlannedExercise[] => ids.map((exerciseId, i) => ({
  id: `i${i}`, exerciseId, sets: 3, repLow: 8, repHigh: 12, why: "", intro: "",
}));

function studio(equip: EquipKey[], items: PlannedExercise[], opts: WarmupOpts = {}) {
  const has = hasFuer({ equip, nurLifeFitness: true });
  return warmupFor(items, LIB, { nurStudio: true, has, ...opts });
}

describe("Aufwärmen im Studiomodus", () => {
  test("nur ein gewähltes Cardio-Modell, ohne die Arbeitssätze zu ändern", () => {
    const items = plan("leg_press", "cable_row");
    const vorher = structuredClone(items);
    for (const key of ["lf:symbio-runner", "lf:integrity-plus-e", "lf:powermill", "lf:symbio-switch"] as const) {
      const drills = studio(["lf:ss-lp", key], items, { bike: true });
      assert.equal(drills.length, 1);
      assert.equal(drills[0].modell?.key, key);
      assert.ok(hatBewegung(drills[0].uebungId));
      assert.deepEqual(drills[0].equipment, [key]);
      assert.equal(drills[0].phase, "raise");
      assert.equal(drills[0].durationSec, 180);
    }
    assert.deepEqual(items, vorher);
  });

  test("respektiert die Bike-Einstellung, geplante Geräte, Tagesform und ausgeblendete Übungen", () => {
    const items = plan("leg_press", "block_c_cross");
    assert.equal(studio(STUDIO_EQUIP, items)[0].modell?.key, "lf:integrity-plus-e");
    const [bike] = studio(STUDIO_EQUIP, items, { bike: true, readiness: { sleep: 3, energy: 3, back: 3, score: 1 } });
    assert.equal(bike.modell?.key, "lf:symbio-switch");
    assert.equal(bike.durationSec, 120);
    const [laufband] = studio(STUDIO_EQUIP, items, { bike: true, disabled: ["block_bike", "block_c_cross"] });
    assert.equal(laufband.modell?.key, "lf:symbio-runner");
  });

  test("ohne Cardio zählt die erste passende Maschine unter Berücksichtigung der Schonung", () => {
    const items = plan("pushup", "seated_back_extension", "leg_press", "cable_row");
    const equip: EquipKey[] = ["lf:pwr-row", "lf:ss-be", "lf:ss-lp"];
    const [erster] = studio(equip, items, { bike: true, backSafe: true });
    assert.equal(erster.modell?.key, "lf:ss-lp");
    assert.equal(erster.uebungId, "leg_press");
    assert.equal(erster.phase, "activate");
    assert.equal(erster.durationSec, 60);
    const [ersatz] = studio(equip, items, { injuries: ["rücken", "knie"] });
    assert.equal(ersatz.modell?.key, "lf:pwr-row");
    assert.match(studio(["lf:ss-adc"], plan("assisted_chin"))[0].cue, /Unterstützung/);
  });

  test("überspringt beim Geräte-Aufwärmen das Kurzhantel-Bankdrücken", () => {
    const has = hasFuer({ equip: ["lf:lbr-of", "lf:ss-lp"], nurLifeFitness: true, studioHanteln: true });
    const drills = warmupFor(plan("bench_db", "leg_press"), LIB, { has, nurStudio: true });
    assert.deepEqual(drills.map((d) => d.modell?.key), ["lf:ss-lp"]);
  });

  test("ohne passendes Modell kein Rückgriff auf freie Übungen oder pauschale Geräte", () => {
    assert.deepEqual(studio(["bike", "m_beinpresse"], plan("leg_press"), { bike: true }), []);
    assert.deepEqual(studio(["lf:ss-cp"], plan("leg_press")), []);
    assert.deepEqual(studio(STUDIO_EQUIP, []), []);
  });

  test("außerhalb des Studiomodus bleibt das geführte Aufwärmen unverändert", () => {
    const items = plan("goblet");
    const opts = { bike: true, has: hasZuhause, seed: "test" };
    const drills = warmupFor(items, LIB, { ...opts, nurStudio: false });
    assert.deepEqual(drills, warmupFor(items, LIB, opts));
    assert.equal(drills[0].id, "bike_easy");
    assert.ok(drills.some((d) => d.phase === "mobilise"));
    assert.ok(drills.some((d) => d.phase === "activate"));
  });
});
