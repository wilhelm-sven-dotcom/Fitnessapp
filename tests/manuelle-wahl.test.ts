import assert from "node:assert/strict";
import test from "node:test";
import { reconcileEntries } from "@/lib/active-session";
import { LIB, STUDIO_EQUIP } from "@/lib/exercises";
import { lastPerfOf } from "@/lib/last-perf";
import { passtZumStudio } from "@/lib/lf-uebernahme";
import { LIFE_FITNESS, modelleFuer } from "@/lib/life-fitness";
import { hasFuer } from "@/lib/orte";
import { NEUTRAL_SCALE } from "@/lib/readiness";
import type { DailySession } from "@/lib/session-model";
import { manuelleWahl } from "@/lib/swap-pool";
import { einheit, ex, satz, uebung } from "./helfer";

const ort = { id: "studio", name: "Studio", nurLifeFitness: true, equip: STUDIO_EQUIP, studioHanteln: true };
const hier = hasFuer(ort);
const brust = ex("chest_press_machine");
const dort = LIFE_FITNESS.find(m => m.code === "OP-CP")!.key;
const lokal = modelleFuer(brust, ort.equip)[0].key;
const plan: DailySession = {
  source: "manuell", id: "S", schemaVersion: 1, date: "2026-03-19", createdAt: "2026-03-19T13:00:00Z",
  name: "Studio", focus: "", briefing: "",
  items: [brust.id, "leg_press"].map((exerciseId, i) => ({
    id: String(i), exerciseId, sets: 2, repLow: 8, repHigh: 12, why: "", intro: "",
  })),
};
const wahl = (id: string | null, s = plan) => manuelleWahl(s, id, LIB, hier, [], ort, { geschont: [] });

test("Einmalig ein fremdes Gerät auswählen und wieder gegen ein Studiogerät tauschen", () => {
  const gast = wahl("0").waehlen(brust.id, dort);
  assert.ok(passtZumStudio(gast, ort, []));
  assert.equal(gast.items[0].modell, dort);
  assert.equal(plan.items[0].modell, undefined);
  assert.ok(!ort.equip.includes(dort));
  const zurueck = wahl("0", gast).waehlen(brust.id, lokal);
  assert.ok(!zurueck.items[0].einmalig);
  assert.equal(zurueck.items[0].modell, lokal);
  const a = wahl(null);
  assert.ok(!a.pool.some(e => e.id === "pushup"));
  const extra = a.waehlen("pushup");
  assert.equal(extra.items.length, 3);
  assert.ok(passtZumStudio(extra, ort, []));
  assert.ok(!passtZumStudio(extra, { ...ort, id: "anderer-ort" }, []));
});

test("Auch im Gesamtkatalog keine Dubletten oder Verletzungen umgehen", () => {
  const auswahl = manuelleWahl(plan, "0", LIB, hier, [], ort, { geschont: ["chest"], backSafe: true });
  for (const id of ["linear_leg_press", "pec_deck", "back_ext"]) {
    assert.ok(auswahl.katalog.find(t => t.ex.id === id)?.gesperrt);
    assert.equal(auswahl.waehlen(id), plan);
  }
  assert.equal(wahl("0").waehlen("pec_deck", dort), plan);
  assert.equal(wahl(null).waehlen(brust.id, dort), plan);
  assert.equal(wahl(null).waehlen("unbekannt"), plan);
});

test("Gleiche Bewegung an einem anderen Modell erhält frische Gewichte und eine eigene Historie", () => {
  const gast = wahl("0").waehlen(brust.id, dort);
  const alt = { "0": [{ weight: "85", reps: "" }] };
  const protokoll = [einheit(1, [{ ...uebung(brust.id, [satz(85, 10)]), modell: lokal }],
    { ortId: ort.id, ort: ort.name })];
  const lastPerf = (id: string, key = lokal) => lastPerfOf(protokoll, id, ort.name, LIB, ort.id, key, key === dort);
  const neu = reconcileEntries(alt, plan, gast, {
    allLib: LIB, lastPerf, scale: NEUTRAL_SCALE, daysAgo: 1, weightStep: 2.5,
  });
  assert.equal(neu[0][0].weight, "");
  assert.equal(lastPerf(brust.id, dort), null);
  protokoll.push(einheit(0, [{ ...uebung(brust.id, [satz(40, 11)]), modell: dort }],
    { ortId: ort.id, ort: ort.name }));
  assert.equal(lastPerf(brust.id, dort)?.sets[0].weight, "40");
  assert.equal(lastPerf(brust.id)?.sets[0].weight, "85");
});
