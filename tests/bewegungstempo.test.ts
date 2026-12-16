import test from "node:test";
import assert from "node:assert/strict";
import { bewegungstempo, takt } from "../lib/bewegungstempo";
import { LIB } from "../lib/exercises";

const uebung = (id: string) => LIB.find(ex => ex.id === id)!;

test("Der Takt startet mit der tatsächlichen Bewegungsrichtung", () => {
  const presse = bewegungstempo(uebung("chest_press_machine"));
  const beuge = bewegungstempo(uebung("goblet"));
  assert.deepEqual(presse?.phasen, { hin: "Drücken", zurueck: "Zurück" });
  assert.deepEqual(presse?.tempo, { hin: 2, zurueck: 3 });
  assert.deepEqual(beuge?.phasen, { hin: "Absenken", zurueck: "Hoch" });
  assert.deepEqual(beuge?.tempo, { hin: 3, zurueck: 2 });
  assert.equal(bewegungstempo(uebung("row_machine"))?.phasen.hin, "Ziehen");
});

test("Individuelle Sekunden sind je Richtung begrenzt und überschreiben keine Vorschläge", () => {
  const ex = uebung("leg_press");
  assert.deepEqual(bewegungstempo(ex, { hin: 1, zurueck: 6 })?.tempo, { hin: 1, zurueck: 6 });
  assert.deepEqual(bewegungstempo(ex, { hin: -1, zurueck: 7 })?.tempo, { hin: 2, zurueck: 3 });
  assert.deepEqual(bewegungstempo(ex, { hin: 1.1, zurueck: 4 })?.tempo, { hin: 2, zurueck: 4 });
  assert.deepEqual(bewegungstempo(ex)?.tempo, { hin: 2, zurueck: 3 });
});

test("Halten, Cardio und explosive Übungen bleiben ohne Taktgeber", () => {
  for (const ex of LIB.filter(e => e.unit !== "Wdh" || ["kb_swing", "push_press", "pullup_negative"].includes(e.id)))
    assert.equal(bewegungstempo(ex), null, ex.name);
});

test("Nur der Phasenbeginn löst ein Signal aus, auch bei verzögertem Timer stimmt die Phase", () => {
  const tempo = { hin: 2, zurueck: 3 };
  assert.deepEqual(takt(tempo, 0), { phase: "hin", wechsel: true, rest: 2 });
  assert.deepEqual(takt(tempo, 1), { phase: "hin", wechsel: false, rest: 1 });
  assert.deepEqual(takt(tempo, 2), { phase: "zurueck", wechsel: true, rest: 3 });
  assert.deepEqual(takt(tempo, 74), { phase: "zurueck", wechsel: false, rest: 1 });
  assert.deepEqual(takt(tempo, 75), { phase: "hin", wechsel: true, rest: 2 });
});
