import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { lastPerfOf, lastPerfRelatedOf } from "@/lib/last-perf";
import { einheit, ex, satz, uebung, warm } from "./helfer";

describe("Trainingsgewichte je Ort", () => {
  const nord = einheit(8, [uebung("leg_press", [satz(80, 10)])], { ort: "Nord" });
  const sued = einheit(2, [uebung("leg_press", [satz(130, 12)])], { ort: "Süd" });
  const alt = einheit(15, [uebung("leg_press", [satz(100, 8)])]);

  it("verwendet nur die Beinpresse des aktiven Studios und respektiert die Auswahl ohne Ort", () => {
    const log = [nord, sued];
    assert.equal(lastPerfOf(log, "leg_press", " NORD ")?.sets[0].weight, "80");
    assert.equal(lastPerfOf(log, "leg_press", "West"), null);
    assert.equal(lastPerfOf(log, "leg_press")?.date, sued.date);
  });

  it("erkennt ein umbenanntes Studio an der Orts-ID und trennt gleichnamige Orte", () => {
    const log = [{ ...nord, ortId: "a" }, { ...sued, ort: "Nord", ortId: "b" }];
    assert.equal(lastPerfOf(log, "leg_press", "Mitte", undefined, "a")?.date, nord.date);
    assert.equal(lastPerfOf(log, "leg_press", "Nord", undefined, "c"), null);
  });

  it("trennt auch Kabelzüge und weitere Life-Fitness-Stationen", () => {
    for (const id of ["cable_row", "linear_leg_press"]) {
      const log = [einheit(1, [uebung(id, [satz(50, 10)])], { ort: "Süd" })];
      assert.equal(lastPerfOf(log, id, "Nord"), null);
    }
  });

  it("erkennt Geräte auch in eigenen Übungen", () => {
    const eigen = ex("leg_press", { id: "eigene", custom: true, req: ["machine"] });
    const log = [einheit(1, [{ ...uebung("leg_press", [satz(80, 10)]), id: eigen.id }], { ort: "Nord" })];
    assert.equal(lastPerfOf(log, eigen.id, "Süd", [eigen]), null);
  });

  it("nutzt ortlose Altdaten nur ohne zugeordnete Arbeitssätze derselben Maschine", () => {
    const warmup = einheit(3, [uebung("leg_press", [warm(20)])], { ort: "Nord" });
    const abgebrochen = einheit(3, [uebung("leg_press", [satz(100, 0)])], { ort: "Süd" });
    const andere = einheit(2, [uebung("hack_squat", [satz(50, 10)])], { ort: "Süd" });
    assert.equal(lastPerfOf([alt, warmup, abgebrochen, andere], "leg_press", "Nord")?.date, alt.date);
    assert.equal(lastPerfOf([alt, sued], "leg_press", "Nord"), null);
    assert.equal(lastPerfOf([nord, { ...sued, ort: undefined }], "leg_press", "Nord")?.date, nord.date);
  });

  it("bevorzugt eine lokale Entlastung vor einer normalen Einheit an einem anderen Ort", () => {
    const entlastung = { ...nord, isDeload: true };
    assert.equal(lastPerfOf([alt, entlastung, sued], "leg_press", "Nord")?.date, nord.date);
  });

  it("zeigt verwandte Maschinen nur am selben Ort und überträgt kein Gewicht", () => {
    const log = [nord, sued];
    assert.equal(lastPerfRelatedOf(log, "hack_squat", "Nord")?.date, nord.date);
    assert.equal(lastPerfRelatedOf(log, "squat_bar", "West"), null);
    assert.equal(lastPerfOf(log, "hack_squat", "Nord"), null);
  });

  it("behält die ortsübergreifende Leistung und Vergleichsanzeige freier Gewichte", () => {
    const frei = einheit(3, [uebung("squat_bar", [satz(40, 8)])], { ort: "Süd" });
    assert.equal(lastPerfOf([frei], "squat_bar", "Nord")?.date, frei.date);
    assert.equal(lastPerfRelatedOf([frei, sued], "squat_db", "Nord")?.date, frei.date);
    assert.equal(lastPerfRelatedOf([frei], "leg_press", "Nord"), null);
  });
});
