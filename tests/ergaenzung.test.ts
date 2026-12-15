import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ActiveSessionState, PrescCtx } from "@/lib/active-session";
import { ergaenzung, satzText } from "@/lib/atlas/ergaenzung";
import { LIB } from "@/lib/exercises";
import { NEUTRAL_SCALE, scaleFor } from "@/lib/readiness";
import type { SetEntry } from "@/lib/types";
import { ex, satz, warm } from "./helfer";

const datum = "2026-03-19T13:00:00Z";
const ctx: PrescCtx = {
  lastPerf: () => ({
    date: datum,
    sets: [warm(15), satz(40, 12, 2), satz(40, 12, 2), satz(40, 12, 2)],
  }),
  scale: NEUTRAL_SCALE,
  weightStep: 2.5,
  hantelStep: 1.25,
};
function stand(exerciseId: string, saetze: SetEntry[]): ActiveSessionState {
  return {
    session: {
      id: "test",
      date: "2026-03-19",
      createdAt: datum,
      source: "manuell",
      schemaVersion: 1,
      name: "Test",
      focus: "",
      briefing: "",
      items: [{ id: "a", exerciseId, sets: 3, repLow: 8, repHigh: 12, why: "", intro: "" }],
    },
    currentIndex: 0,
    backSafe: false,
    startedAt: datum,
    schemaVersion: 1,
    phase: "exercise",
    entries: { a: saetze, entfernt: [satz(50, 9, 0)] },
  };
}
const frei = stand("leg_press", [satz(80, 10, 0)]);
const brust = ex("chest_press_machine");
describe("ATLAS vor einer spontanen Ergänzung", () => {
  it("verwendet nur die Leistung der gewählten Übung und passende Gewichtsstufen", () => {
    const rat = ergaenzung(frei, brust, LIB, ctx);
    assert.equal(rat.anzahl, 3);
    assert.match(rat.grund, /Brust · noch kein Arbeitssatz/);
    assert.match(rat.tipp, /40 kg × 12/);
    assert.match(rat.tipp, /42,5 kg/);
    const hantel = ergaenzung(frei, ex("bench_db"), LIB, ctx);
    assert.match(hantel.tipp, /41,25 kg pro Hantel/);
  });
  it("zählt Arbeitssätze des Zielmuskels und ignoriert leere oder entfernte Sätze sowie Warm-ups", () => {
    const st = stand("pec_deck", [
      warm(20),
      satz(35, 10),
      satz(35, 9),
      satz(35, 0),
      { weight: "35", reps: "" },
    ]);
    const vorher = JSON.stringify(st);
    const rat = ergaenzung(st, brust, LIB, ctx);
    assert.equal(rat.anzahl, 2);
    assert.match(rat.grund, /2 Sätze direkt/);
    assert.equal(JSON.stringify(st), vorher);
  });
  it("berücksichtigt den Trizeps bei Druckübungen und drosselt nach einem Satz am Limit", () => {
    const st = stand("chest_press_machine", [satz(40, 12), satz(40, 9, 0)]);
    const rat = ergaenzung(st, ex("pushdown"), LIB, ctx);
    assert.equal(rat.anzahl, 1);
    assert.match(rat.grund, /Trizeps · 2 Sätze indirekt/);
    assert.match(rat.grund, /Limit/);
    assert.equal(satzText(1), "1 Satz");
  });
  it("startet neue Übungen behutsam und meldet den Ausführungstipp", () => {
    const rat = ergaenzung(frei, brust, LIB, { ...ctx, lastPerf: () => null });
    assert.equal(rat.anzahl, 2);
    assert.match(rat.grund, /Teste die Bewegung/);
    assert.ok(rat.tipp.length > 0);
    assert.doesNotMatch(rat.tipp, /Zuletzt/);
  });
  it("nimmt Rücksicht auf Tagesform, Schonung und den Wiedereinstieg", () => {
    assert.equal(ergaenzung(frei, brust, LIB, { ...ctx, scale: scaleFor("low") }).anzahl, 2);
    assert.equal(ergaenzung(frei, brust, LIB, ctx, [], true).anzahl, 2);
    assert.equal(ergaenzung(frei, brust, LIB, ctx, ["triceps"]).erlaubt, false);
    assert.equal(ergaenzung({ ...frei, backSafe: true }, ex("deadlift"), LIB, ctx).erlaubt, false);
    assert.equal(ergaenzung(frei, { ...brust, sets: 1 }, LIB, ctx).anzahl, 1);
  });
  it("hängt Ausdauer als einen Block an und berücksichtigt bereits erledigte Minuten", () => {
    const st = stand("block_bike", [satz("", 5)]);
    const rat = ergaenzung(st, ex("block_c_lauf"), LIB, ctx);
    assert.equal(rat.cardio, true);
    assert.equal(rat.anzahl, 1);
    assert.match(rat.grund, /5 Minuten/);
    assert.doesNotMatch(rat.grund, /Satz|Sätze/);
    assert.equal(ergaenzung(st, ex("block_c_lauf"), LIB, ctx, ["quads"]).erlaubt, false);
  });
});
