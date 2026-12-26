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
import { geschonteMuskeln, schoneMuskeln } from "@/lib/tagesplan";
import { auswahlTreffer, tauschAlternativen } from "@/lib/uebungsauswahl";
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
  for (const id of ["linear_leg_press", "back_ext"]) {
    assert.ok(auswahl.katalog.find(t => t.ex.id === id)?.gesperrt);
    assert.equal(auswahl.waehlen(id), plan);
    assert.equal(auswahl.waehlen(id, undefined, true), plan);
  }
  const verletzt = manuelleWahl(plan, "0", LIB, hier, [], ort, { geschont: ["shoulders"], injuries: ["schulter"] });
  assert.equal(verletzt.waehlen("shoulder_press_machine", undefined, true), plan);
  assert.equal(verletzt.katalog.find(t => t.ex.id === "shoulder_press_machine")?.gesperrt, "Verletzung im Profil");
  assert.equal(wahl("0").waehlen("pec_deck", dort), plan);
  assert.equal(wahl(null).waehlen(brust.id, dort), plan);
  assert.equal(wahl(null).waehlen("unbekannt"), plan);
});

test("Geschonte Muskeln lassen sich nur beim Tausch unter Alle ausdrücklich bestätigen", () => {
  const auswahl = manuelleWahl(plan, "0", LIB, hier, ["pec_deck"], ort, { geschont: ["chest"] });
  assert.equal(auswahl.waehlen("pec_deck"), plan);
  const opt = { ...auswahl, aktuell: brust.id, equip: ort.equip, suche: "" };
  assert.ok(!auswahlTreffer({ ...opt, alle: false }).some(t => t.ex.id === "pec_deck"));
  const alle = auswahlTreffer({ ...opt, alle: true });
  const fly = alle.find(t => t.ex.id === "pec_deck")!;
  assert.equal(fly.gesperrt, undefined);
  assert.deepEqual(fly.trotzSchonung, ["chest"]);
  assert.deepEqual(tauschAlternativen(alle, brust), []);
  const gewechselt = auswahl.waehlen(fly.ex.id, fly.modell?.key, true);
  assert.deepEqual(gewechselt.items[0].trotzSchonung, { id: "pec_deck", muskeln: ["chest"] });
  assert.equal(gewechselt.items[1], plan.items[1]);
  const geladen: DailySession = JSON.parse(JSON.stringify(gewechselt));
  assert.ok(passtZumStudio(geladen, ort, []));
  assert.equal(schoneMuskeln(geladen, LIB, ["chest"]), geladen);
  const ersetzt = wahl("0", geladen).waehlen("cable_row");
  assert.equal(ersetzt.items[0].trotzSchonung, undefined);
  const ergaenzen = manuelleWahl(plan, null, LIB, hier, [], ort, { geschont: ["chest"] });
  assert.equal(ergaenzen.waehlen("pec_deck", undefined, true), plan);
});

test("Die einmalige Wahl gilt nur für den bestätigten Muskel an der ausgewählten Übung", () => {
  const auswahl = manuelleWahl(plan, "1", LIB, hier, [], ort, { geschont: ["triceps"] });
  const neu = auswahl.waehlen("bench_db", undefined, true);
  assert.deepEqual(neu.items[1].trotzSchonung, { id: "bench_db", muskeln: ["triceps"] });
  const start = schoneMuskeln(neu, LIB, ["triceps"]);
  assert.deepEqual(start.items.map(it => it.exerciseId), ["bench_db"]);
  assert.equal(schoneMuskeln(neu, LIB, ["chest", "triceps"]).items.length, 0);
  assert.equal(schoneMuskeln({ ...neu, edited: false }, LIB, ["triceps"]).items.length, 0);
  assert.deepEqual(geschonteMuskeln(ex("block_c_lauf"), ["biceps", "calves", "hamstrings"]), ["calves", "hamstrings"]);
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
