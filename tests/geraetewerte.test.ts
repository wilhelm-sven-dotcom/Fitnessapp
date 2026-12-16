import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ohneZugaenge } from "@/lib/datensicherung";
import { geraeteschluessel, geraetewerte } from "@/lib/geraetewerte";
import type { AppSettings } from "@/lib/types";

describe("Life-Fitness-Einstellungen", () => {
  const id = geraeteschluessel("gym_studio", "lf:ss-haa", "hip_abduction");
  it("trennt Orte, Modelle und Bewegungen desselben Kombigeräts", () => {
    assert.equal(new Set([
      id,
      geraeteschluessel("gym_2", "lf:ss-haa", "hip_abduction"),
      geraeteschluessel("gym_studio", "lf:ss-shb", "hip_abduction"),
      geraeteschluessel("gym_studio", "lf:ss-haa", "hip_adduction"),
    ]).size, 4);
  });
  it("zeigt nur ausgefüllte, validierte Angaben und erhält Markierungen wie 0 und A", () => {
    assert.equal(geraetewerte(undefined), null);
    assert.equal(geraetewerte({ sitz: "  ", notiz: "" }), null);
    assert.deepEqual(geraetewerte({ sitz: " 0 ", griff: " A ", radius: "B bis D", lehne: "  " }),
      { sitz: "0", griff: "A", radius: "B bis D" });
    assert.equal(geraetewerte({ notiz: "x".repeat(200) })?.notiz?.length, 140);
    assert.equal(geraetewerte(JSON.parse('{"sitz":12,"radius":{},"sonstiges":"keine Angabe"}')), null);
  });
  it("lässt persönliche Werte beim Export vollständig erhalten", () => {
    const geraetewerte = { [id]: { sitz: "4", notiz: "rote Markierung" } };
    assert.deepEqual(ohneZugaenge({ geraetewerte } as AppSettings).geraetewerte, geraetewerte);
  });
});
