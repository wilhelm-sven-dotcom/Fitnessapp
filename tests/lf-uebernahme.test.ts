import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { LIB, STUDIO_BISHER, STUDIO_EQUIP } from "@/lib/exercises";
import { hasFuer, mitOrtsbezug, mitOrtsnamen, ORT_STUDIO_ID } from "@/lib/orte";
import { katalogNr, modelleFuer } from "@/lib/life-fitness";
import { modellPlan, modellZuordnung, satzAnzahl, studioVerlauf } from "@/lib/lf-uebernahme";
import { reqOk } from "@/lib/progression";
import { generateFallbackSession } from "@/lib/session-fallback";
import { lastPerfOf } from "@/lib/last-perf";
import { einheit, ex, hasStudio, satz, uebung, warm } from "./helfer";
const ort = {
  id: ORT_STUDIO_ID,
  name: "Neuer Name",
  equip: STUDIO_EQUIP,
  nurGeraete: true,
  nurLifeFitness: true,
};
const frueher = hasFuer({ equip: STUDIO_BISHER, nurGeraete: true });

describe("Übernahme der Sätze auf Life Fitness", () => {
  it("behält bei mehreren Namenswechseln Sätze und Gewichtsvorschläge ohne doppelte Einträge", () => {
    const alt = { ...ort, name: "Fitness Nord" };
    const neu = mitOrtsnamen(mitOrtsnamen(alt, "Fit Nord"), "Test Studio");
    const protokoll = [
      einheit(8, [uebung("row_machine", [satz(55, 10)])], { ort: "Fitness Nord" }),
      einheit(6, [uebung("leg_press", [satz(90, 8)])], { ort: " FIT NORD " }),
      einheit(3, [uebung("leg_press", [satz(130, 9)])], { ort: "Fitness Nord", ortId: "anderer" }),
    ];
    const vorher = structuredClone(protokoll);
    const gyms = [neu, { ...alt, id: "anderer" }];
    const log = mitOrtsbezug(protokoll, gyms);
    const verlauf = studioVerlauf(log, neu);
    assert.equal(satzAnzahl(verlauf.uebernommen), 1);
    assert.equal(verlauf.uebernommen[0].ziel?.id, "cable_row");
    assert.equal(satzAnzahl(verlauf.gleich), 1);
    assert.equal(lastPerfOf(log, "leg_press", neu.name, LIB, neu.id)?.sets[0].weight, "90");
    assert.equal(lastPerfOf(log, "leg_press", alt.name, LIB, "anderer")?.sets[0].weight, "130");
    assert.deepEqual(mitOrtsbezug(log, gyms), log);
    assert.deepEqual(protokoll, vorher);
  });

  it("rät bei mehrdeutigen früheren Namen nicht und ignoriert defekte Importe", () => {
    const eins = { ...ort, fruehereNamen: ["Nord"] };
    const zwei = { ...eins, id: "zweiter", name: "West" };
    const defekt = { ...ort, fruehereNamen: "Nord" as unknown as string[] };
    const alt = einheit(5, [uebung("leg_press", [satz(110, 10)])], { ort: "Nord" });
    assert.equal(mitOrtsbezug([alt], [eins, zwei])[0], alt);
    assert.equal(mitOrtsbezug([alt], [defekt])[0], alt);
    assert.deepEqual(mitOrtsnamen(mitOrtsnamen(eins, "Nord"), ort.name).fruehereNamen, ["Nord"]);
  });

  it("kennt bei der alten Studioauswahl alle Entsprechungen außer der Hack-Squat", () => {
    const alt = LIB.filter((e) => reqOk(e, frueher));
    const map = modellZuordnung(ort);
    assert.deepEqual(
      alt.filter((e) => !map.has(e.id)).map((e) => e.id),
      ["hack_squat"],
    );
    for (const [id, nr] of [
      ["leg_press", "001"],
      ["pec_deck", "013"],
      ["calf_seated", "005"],
      ["row_machine", "069"],
      ["block_bike", "121"],
    ]) {
      assert.equal(katalogNr(modelleFuer(map.get(id)!, ort.equip)[0]), nr);
    }
    for (const e of alt.filter((e) => !["row_machine", "calf_seated", "hack_squat"].includes(e.id)))
      assert.equal(map.get(e.id)?.id, e.id);
    for (const e of map.values()) assert.ok(modelleFuer(e, ort.equip).length);
  });

  it("erhält alle Lasten, Wiederholungen, Notizen und Reserven ohne eine Sitzung zu kopieren", () => {
    const historisch = einheit(
      15,
      [
        { ...uebung("row_machine", [warm(20), satz(65, 10, 1), satz(60, 12, 2)]), note: "Sitz 4" },
        uebung("leg_press", [satz(90, 8, 2)]),
        uebung("hack_squat", [satz(30, 10)]),
        uebung("calf_seated", [satz(40, 12, 1)]),
      ],
      { ort: "Studio" },
    );
    const jetzt = einheit(
      1,
      [uebung("cable_row", [satz(25, 11, 2)]), uebung("calf_extension", [satz(20, 12)])],
      { ort: "Neuer Name", ortId: ort.id },
    );
    const andere = einheit(1, [uebung("row_machine", [satz(120, 12)])], {
      ort: "Nebenan",
      ortId: "andererOrt",
    });
    const log = [historisch, jetzt, andere];
    const kopie = structuredClone(log);
    for (let i = 0; i < 2; i++) {
      const v = studioVerlauf(log, ort);
      assert.deepEqual(v.hier, [historisch, jetzt]);
      assert.equal(satzAnzahl(v.gleich), 3);
      assert.equal(satzAnzahl(v.uebernommen), 3);
      assert.equal(satzAnzahl(v.ohne), 1);
      assert.deepEqual(
        v.uebernommen.map((s) => s.ziel?.id),
        ["cable_row", "calf_extension"],
      );
      assert.deepEqual(v.uebernommen[0].von, historisch.exercises[0]);
      assert.equal(v.ohne[0].von.id, "hack_squat");
    }
    assert.deepEqual(log, kopie);
    assert.equal(lastPerfOf(log, "leg_press", ort.name, LIB, ort.id)?.sets[0].weight, "90");
    assert.equal(lastPerfOf([historisch], "cable_row", ort.name, LIB, ort.id), null);
    assert.equal(lastPerfOf(log, "cable_row", ort.name, LIB, ort.id)?.sets[0].weight, "25");
  });

  it("verknüpft sehr alte maschinelle Sätze ohne Ortsangabe nur beim Standardstudio", () => {
    const log = [
      einheit(200, [
        uebung("calf_seated", [satz(45, 10)]),
        uebung("pushup", [satz("", 10)]),
        uebung("row_machine", [warm(20)]),
      ]),
    ];
    assert.equal(satzAnzahl(studioVerlauf(log, ort).uebernommen), 1);
    assert.equal(studioVerlauf(log, { ...ort, id: "andererOrt" }).hier.length, 0);
  });

  it("bereinigt einen manuellen Altplan vor dem Start und lässt abgeschlossene Einheiten in Ruhe", () => {
    const basis = generateFallbackSession({ allLib: LIB, has: frueher, budgetMin: 45, log: [] });
    const alt = {
      ...basis,
      edited: true,
      items: ["row_machine", "cable_row", "hack_squat", "squat_bw", "calf_seated", "leg_press"].map(
        (exerciseId, i) => ({ ...basis.items[0], exerciseId, id: "i" + i, sets: 4 }),
      ),
    };
    const neu = modellPlan(alt, ort);
    assert.deepEqual(
      neu.items.map((it) => [it.id, it.exerciseId, it.sets]),
      [
        ["i0", "cable_row", 4],
        ["i4", "calf_extension", 4],
        ["i5", "leg_press", 4],
      ],
    );
    assert.equal(modellPlan(neu, ort), neu);
    assert.ok(!modellPlan(neu, ort, ["leg_press"]).items.some((it) => it.exerciseId === "leg_press"));
    assert.deepEqual(
      modellPlan(alt, ort, ["calf_extension"]).items.map((it) => it.exerciseId),
      ["cable_row", "leg_press"],
    );
    const gespeichert = { ...alt, completedAt: "2026-01-02" };
    assert.equal(modellPlan(gespeichert, ort), gespeichert);
  });

  it("verhindert auch in Sonderplänen alte Maschinen und frei angelegte Sammelübungen", () => {
    const eigen = ex("leg_press", { id: "fremd", custom: true, req: ["machine"] });
    assert.equal(reqOk(eigen, hasStudio), false);
    for (const variant of ["normal", "reset", "exam"] as const) {
      const s = generateFallbackSession({
        allLib: [eigen, ...LIB],
        log: [],
        has: hasStudio,
        budgetMin: 75,
        variant,
      });
      assert.ok(s.items.length);
      for (const it of s.items) assert.ok(modelleFuer(ex(it.exerciseId), ort.equip).length);
    }
  });
});
