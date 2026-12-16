import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { monatscheck } from "@/lib/monatscheck";
import type { LoggedSession, ModellKey } from "@/lib/types";
import { einheit, ex, satz, uebung, warm } from "./helfer";

const lib = [ex("chest_press_machine")];
const tag = (n: number) => new Date(2026, 2, n, 12);
function training(n: number, kg = 50, anzahl = 3, modell?: ModellKey): LoggedSession {
  const geraet = uebung(lib[0].id, [warm(15), ...Array.from({ length: anzahl }, () => satz(kg, 10, 2))]);
  return einheit(0, [{ ...geraet, modell }], { date: tag(n).toISOString(), ortId: "studio" });
}
function bilanz(log: LoggedSession[], datum = 19) {
  return monatscheck(log, lib, tag(1), tag(datum)).muskeln;
}
const brust = (log: LoggedSession[], datum = 19) => bilanz(log, datum).find(b => b.muskel === "chest")!;

describe("Muskelbilanz im Monatscheck", () => {
  it("vergleicht gleiche Monatsabschnitte, zählt sekundäre Muskeln halb und trennt Leistung von Umfang", () => {
    const daten = [training(5 - 28), training(0), training(1), training(8, 52.5), training(15, 52.5), training(21)];
    const b = brust(daten);
    assert.equal(b.saetze, 9);
    assert.equal(b.proWoche, 9 * 7 / 19);
    assert.equal(b.vorher, 3 * 7 / 19);
    assert.equal(b.leistung?.befund, "fortschritt");
    assert.equal(b.status, "Leistung steigt");
    const arm = bilanz(daten).find(x => x.muskel === "triceps")!;
    assert.equal(arm.direkt, 0);
    assert.equal(arm.indirekt, 9);
    assert.equal(arm.saetze, 4.5);
    assert.equal(arm.leistung, undefined);
  });

  it("überspringt Aufwärmsätze, unbekannte Übungen, Entlastung und Prüfungen", () => {
    const daten = [training(1), { ...training(4), isDeload: true }, { ...training(6), isExam: true },
      { ...training(9), isBackReset: true }, einheit(0, [uebung("leg_press", [satz(80, 8)])], { date: tag(2).toISOString() })];
    assert.equal(brust(daten).saetze, 3);
    assert.equal(bilanz(daten).find(x => x.muskel === "core")?.saetze, 0);
    assert.equal(brust(daten, 6).proWoche, undefined);
    assert.equal(brust(daten).status, "Noch offen");
  });

  it("schätzt den Umfang ohne Nachholpflicht ein und achtet auf die Erholung", () => {
    const daten = [training(1, 50, 2), training(8, 50, 2), training(15, 50, 2)];
    assert.equal(brust(daten).ziel.min, 3);
    assert.equal(brust(daten).status, "Wenig Umfang");
    assert.equal(brust([training(1), training(8), training(15)]).status, "Im Zielbereich");
    assert.equal(brust([...daten, { ...training(16), isDeload: true }]).status, "Erholung zuerst");
    assert.equal(brust([...daten, { ...training(16), backTraffic: "red" }]).status, "Erholung zuerst");
    const viel = [1, 3, 5, 6, 7, 9, 10, 12, 14, 16].map(n => training(n, 50, 6));
    assert.equal(brust(viel).status, "Hoher Umfang");
  });

  it("beginnt nach Modellwechsel neu mit dem Leistungsvergleich", () => {
    const daten = [training(1, 40, 3, "lf:ss-cp"), training(8, 50, 3, "lf:ss-cpx"), training(15, 50, 3, "lf:ss-cpx")];
    assert.equal(brust(daten).leistung?.befund, "offen");
    assert.equal(brust(daten).leistung?.tage, 2);
    assert.equal(brust(daten).saetze, 9);
  });
});
