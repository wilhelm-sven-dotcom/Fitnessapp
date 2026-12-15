import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LIB } from "@/lib/exercises";
import { lastPerfOf } from "@/lib/last-perf";
import { mitOrtsbezug } from "@/lib/orte";
import { prTimeline } from "@/lib/records";
import { sessionVolume } from "@/lib/stats";
import { korrigiereVerlauf, letzterEintrag } from "@/lib/verlauf-korrektur";
import type { LoggedSession } from "@/lib/types";
import { einheit, satz, uebung, warm } from "./helfer";

const presse = "chest_press_machine";
const stelle = (einheit: LoggedSession, satzIndex: number, uebungIndex = 0) =>
  ({ einheit, uebungIndex, satzIndex });

describe("Korrekturen im gespeicherten Verlauf", () => {
  it("ändert nur den gewählten Satz, erhält die Pausen und trainiert am richtigen Ort weiter", () => {
    const alt = einheit(4, [{
      ...uebung(presse, [warm(15), satz(50, 10), { ...satz(500, 10, 0), pauseDavorSek: 90 }]),
      note: "Sitz 4",
    }], { ort: "Studio alt", debrief: ["Falscher Rekord"], note: "Samstag" });
    const andere = einheit(1, [uebung(presse, [satz(60, 12)])], { ortId: "andere" });
    const log = [alt, andere];
    const [anzeige] = mitOrtsbezug(log, [{ id: "hier", name: "Studio", fruehereNamen: ["Studio alt"], equip: [] }]);
    const neu = korrigiereVerlauf(log, stelle(anzeige, 2), satz(52.5, 9, 2), LIB)!;
    assert.equal(neu[1], andere);
    assert.equal(neu[0].note, "Samstag");
    assert.equal(neu[0].exercises[0].note, "Sitz 4");
    assert.equal(neu[0].ortId, undefined);
    assert.deepEqual(neu[0].exercises[0].sets, [warm(15), satz(50, 10), { ...satz(52.5, 9, 2), pauseDavorSek: 90 }]);
    assert.equal(alt.exercises[0].sets[2].weight, "500");
    assert.equal(sessionVolume(neu[0]), 972.5);
    assert.equal(lastPerfOf(neu, presse, "Studio alt", LIB)?.sets[2].weight, "52.5");
    assert.doesNotMatch(neu[0].debrief!.join(" "), /Falscher Rekord/);
    assert.equal(korrigiereVerlauf(neu, stelle(anzeige, 2), null, LIB), null);
  });

  it("berechnet spätere Rekorde neu und behält unabhängige Rückblicke", () => {
    const a = einheit(9, [uebung(presse, [satz(600, 10)])]);
    const b = einheit(5, [uebung(presse, [satz(65, 10)])], { debrief: ["Kein Rekord"] });
    const c = einheit(1, [uebung("plank", [satz("", 60)])], { debrief: ["Eigene Auswertung"] });
    const neu = korrigiereVerlauf([a, b, c], stelle(a, 0), satz(60, 10), LIB)!;
    assert.equal(prTimeline(neu)[0].date, b.date);
    assert.match(neu[1].debrief![0], /Rekord/);
    assert.notEqual(neu[1].debrief![0], "Kein Rekord");
    assert.equal(neu[2], c);
  });

  it("verwechselt zwei zeitgleiche Einheiten nicht und lehnt einen veralteten Entwurf ab", () => {
    const a = einheit(1, [uebung(presse, [satz(55, 10)])], { ortId: "studio1" });
    const b = einheit(1, [uebung(presse, [satz(50, 10)])], { date: a.date, ortId: "studio2" });
    const ziel = stelle(b, 0);
    const neu = korrigiereVerlauf([a, b], ziel, satz(52.5, 10), LIB)!;
    assert.equal(neu[0], a);
    assert.equal(neu[1].exercises[0].sets[0].weight, "52.5");
    assert.equal(korrigiereVerlauf(structuredClone([a, b]), ziel, null, LIB), null);
  });

  it("korrigiert auch Sekunden und Intensität sowie eine irrtümliche RIR-Angabe", () => {
    const a = einheit(1, [uebung("plank", [{ ...satz("", 40), intensity: 1 }]), uebung(presse, [satz(60, 10, 0)])]);
    const neu = korrigiereVerlauf([a], stelle(a, 0), { ...satz(8, 30, 2), intensity: 5 }, LIB)!;
    assert.deepEqual(neu[0].exercises[0].sets[0], { ...satz("", 30), intensity: 5 });
    const ohneRir = korrigiereVerlauf(neu, stelle(neu[0], 0, 1), satz(60, 10), LIB)!;
    assert.deepEqual(ohneRir[0].exercises[1].sets, [satz(60, 10)]);
  });

  it("entfernt die unmittelbar folgende Pausenmessung, aber keine weiteren", () => {
    const saetze = [warm(15), satz(50, 9), ...[90, 110, 125].map(pauseDavorSek => ({ ...satz(55, 10), pauseDavorSek }))];
    const a = einheit(1, [uebung(presse, saetze)]);
    const neu = korrigiereVerlauf([a], stelle(a, 2), null, LIB)!;
    assert.deepEqual(neu[0].exercises[0].sets, [warm(15), satz(50, 9), satz(55, 10), saetze[4]]);
    assert.equal(saetze[3].pauseDavorSek, 110);
  });

  it("lässt nach dem letzten Arbeitssatz keine leere Übung oder Einheit zurück", () => {
    const a = einheit(0, [uebung(presse, [warm(20), satz(60, 10)]), uebung("plank", [satz("", 25)])]);
    assert.equal(letzterEintrag(stelle(a, 1)), false);
    const neu = korrigiereVerlauf([a], stelle(a, 1), null, LIB)!;
    assert.deepEqual(neu[0].exercises, [a.exercises[1]]);
    assert.equal(letzterEintrag(stelle(neu[0], 0)), true);
    assert.deepEqual(korrigiereVerlauf(neu, stelle(neu[0], 0), null, LIB), []);
  });

  it("lässt Cardio, ungültige Zuordnungen und unveränderte Einträge unangetastet", () => {
    const a = einheit(0, [uebung(presse, [satz(50, 10)]), { id: "rad", name: "Rad", unit: "Min", sets: [satz("", 20)] }]);
    const log = [a];
    assert.equal(korrigiereVerlauf(log, stelle(a, 0), satz(50, 10), LIB), log);
    assert.equal(korrigiereVerlauf(log, stelle(a, 0, 1), null, LIB), null);
    assert.equal(korrigiereVerlauf(log, stelle(a, 5), null, LIB), null);
    assert.equal(korrigiereVerlauf(log, stelle(a, 0), satz(50, 0), LIB), null);
    assert.equal(korrigiereVerlauf(log, stelle(a, 0), satz(50, 8, 5), LIB), null);
  });
});
