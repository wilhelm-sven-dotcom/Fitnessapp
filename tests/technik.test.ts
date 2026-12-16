import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LIB } from "@/lib/exercises";
import { technikAnsage, technikFehler } from "@/lib/technik";
import { ex } from "./helfer";

describe("Fehlerbilder und gesprochene Korrekturen", () => {
  it("deckt jede Katalogübung mit einer kurzen, eigenständigen Ansage ab", () => {
    for (const e of LIB) {
      const tipp = technikAnsage(e);
      const fehler = technikFehler(e);
      assert.match(tipp, /^[^.!?]{8,80}\.$/, e.id);
      assert.ok(fehler && fehler.length > 10, e.id);
      assert.notEqual(fehler, tipp, e.id);
    }
  });

  it("beachtet die umgekehrte Wirkung des Gegengewichts", () => {
    for (const id of ["assisted_dip", "assisted_chin"])
      assert.match(technikAnsage(ex(id)), /mehr Gegengewicht/);
  });

  it("differenziert beim Rücken zwischen Stützen und Strecken", () => {
    assert.match(technikFehler(ex("birddog")) ?? "", /Becken/);
    assert.match(technikAnsage(ex("seated_back_extension")), /aufrechte/);
    assert.match(technikAnsage(ex("deadbug")), /Rücken am Boden/);
  });

  it("vermeidet fremde Anweisungen zu eigenen oder unbekannten Übungen", () => {
    for (const e of [{ ...ex("leg_press"), custom: true }, { ...ex("leg_press"), id: "kein-geraet" }]) {
      assert.equal(technikFehler(e), null);
      assert.equal(technikAnsage(e), "");
    }
  });
});
