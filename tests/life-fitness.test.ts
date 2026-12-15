import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { DEFAULT_EQUIP, LIB, MASCHINEN_KEYS, STUDIO_BISHER, STUDIO_EQUIP } from "@/lib/exercises";
import { fmtKennzahl, seriesFor } from "@/lib/exercise-series";
import {
  LIFE_FITNESS, STUDIO_LF1, ausBildkatalog, katalogNr, mitModellen, modellBild, modelleFuer, modellSuche,
} from "@/lib/life-fitness";
import { cleanEquip, ensureOrte, hasFuer, mitLifeFitnessModus, ortSignatur, ORT_STUDIO_ID } from "@/lib/orte";
import { reqOk } from "@/lib/progression";
import { generateFallbackSession } from "@/lib/session-fallback";
import { addItem } from "@/lib/session-model";
import { addPoolFor, swapPoolFor } from "@/lib/swap-pool";
import { availableExercises } from "@/lib/today-session";
import type { AppSettings, EquipKey, GymProfile } from "@/lib/types";
import { weeklyMuscleVolume } from "@/lib/volume";
import { einheit, ex, hasStudio, satz, uebung } from "./helfer";

const auswahl = "LF1: 001, 002, 003, 004, 005, 006, 008, 009, 010, 011, 012, 013, 014, 015, 019, 020, 023, 024, 026, 027, 047, 066, 067, 068, 069, 070, 071, 087, 088, 090, 092, 093, 095, 096, 100, 110, 120, 121";
const kraft = (equip: EquipKey[]) =>
  availableExercises(LIB, hasFuer({ equip, nurGeraete: true })).map((e) => e.id).sort();

describe("Life Fitness · Bildkatalog LF1", () => {
  test("eindeutige Modelle, lokale WebP-Fotos, Herstellerlinks und passende Übungen", () => {
    const keys = LIFE_FITNESS.map((m) => m.key);
    assert.ok(keys.length >= 147);
    assert.equal(new Set(keys).size, keys.length);
    assert.deepEqual(cleanEquip(keys), keys);
    assert.equal(new Set(LIB.map((e) => e.id)).size, LIB.length);
    for (const m of LIFE_FITNESS) {
      const url = new URL(m.url);
      assert.equal(url.origin, "https://www.lifefitness.com");
      assert.deepEqual(ausBildkatalog(katalogNr(m)), [m.key]);
      const bild = readFileSync("public" + modellBild(m));
      assert.equal(bild.toString("ascii", 8, 12), "WEBP");
      const equip: EquipKey[] = ["bar", "db", m.key];
      const has = hasFuer({ equip });
      assert.ok(LIB.some((e) => reqOk(e, has) && modelleFuer(e, equip).includes(m)), m.key);
    }
  });

  test("liest nur gültige Listen und übernimmt die 38 gewählten Nummern genau einmal", () => {
    assert.deepEqual(ausBildkatalog(auswahl), STUDIO_LF1);
    assert.equal(STUDIO_LF1.length, 38);
    assert.deepEqual(STUDIO_EQUIP, STUDIO_LF1);
    assert.deepEqual(ausBildkatalog("1, 001\n011; 039"), ["lf:ss-lp", "lf:ss-cp", "lf:op-lr"]);
    for (const falsch of ["", "LF1:", "LF2: 001", "001, 000", "039, 999", "11.5", "1a", "-1"]) {
      assert.equal(ausBildkatalog(falsch), null);
    }
    assert.ok(modellSuche(LIFE_FITNESS[0], "Life Fitness SS LP"));
    assert.ok(modellSuche(LIFE_FITNESS[26], "027 Ruecken"));
    assert.ok(modellSuche(LIFE_FITNESS[10], "brustpresse insignia"));
  });

  test("behält freie Gewichte, entfernt auf Wunsch pauschale Geräte und verwirft unbekannte IDs", () => {
    const vorher: EquipKey[] = ["bar", "db", "cable", "bench", "bike", "m_waden", "lf:ss-lp"];
    assert.deepEqual(mitModellen(vorher, ["lf:ss-cp", "lf:ss-cp"], true), ["bar", "db", "lf:ss-cp"]);
    assert.deepEqual(mitModellen(vorher, [], false), vorher.slice(0, -1));
    assert.deepEqual(cleanEquip(["machine", "lf:ss-lp", "lf:ss-lp", "lf:fehlend"]),
      [...MASCHINEN_KEYS.filter((k) => k !== "m_beinpresse"), "lf:ss-lp"]);
  });
});

describe("Studio · Ortsprofil", () => {
  const alt: GymProfile = {
    id: ORT_STUDIO_ID, name: "Studio", equip: STUDIO_BISHER, nurGeraete: true, weightStep: 5,
  };
  const settings = { orteM1: true, geraeteM1: true, activeGymId: alt.id } as AppSettings;
  test("richtet das Studio neu ein und aktualisiert die alte Vorgabe genau einmal", () => {
    const frisch = ensureOrte([], DEFAULT_EQUIP, {} as AppSettings);
    assert.deepEqual(frisch.gyms[0].equip, DEFAULT_EQUIP);
    assert.deepEqual(frisch.gyms[1].equip, STUDIO_EQUIP);
    assert.equal(frisch.gyms[1].nurLifeFitness, true);
    assert.equal(frisch.gyms[1].nurGeraete, true);
    const neu = ensureOrte([alt], [], settings);
    assert.deepEqual(neu.gyms[0].equip, STUDIO_EQUIP);
    assert.equal(neu.gyms[0].nurLifeFitness, true);
    assert.equal(neu.gyms[0].weightStep, 5);
    assert.notEqual(ortSignatur(neu.gyms[0]), ortSignatur(alt));
    assert.equal(ensureOrte(neu.gyms, [], settings).changed, false);
    const bearbeitet = { ...neu.gyms[0], nurLifeFitness: false, equip: STUDIO_BISHER };
    assert.deepEqual(ensureOrte([bearbeitet], [], settings).gyms, [bearbeitet]);
  });

  test("beschränkt individuelle Modellauswahlen auf genau diese Modelle und schont andere Orte", () => {
    const andere = { ...alt, name: "Reise", id: "hotel" };
    const studio = { ...alt, name: "Mein Studio", equip: cleanEquip(["cable", "lf:ss-lp"]) };
    assert.deepEqual(ensureOrte([andere, studio], [], settings).gyms, [
      andere, { ...studio, equip: ["lf:ss-lp"], nurLifeFitness: true },
    ]);
    assert.deepEqual(ensureOrte([andere], [], settings).gyms, [andere]);
  });

  test("übernimmt bisherige gemischte und rein pauschale Studios ohne zusätzliche Maschinen", () => {
    const gemischt: GymProfile = { ...alt, studioLF1: true, equip: [...STUDIO_BISHER, ...STUDIO_LF1, "rings"] };
    const eigeneListe: GymProfile = { ...alt, equip: ["cable", "m_beinpresse", "bar"] };
    for (const vorher of [gemischt, eigeneListe]) {
      const { gyms } = ensureOrte([vorher], vorher.equip, settings);
      assert.deepEqual(gyms[0].equip, STUDIO_LF1);
      assert.equal(gyms[0].nurLifeFitness, true);
      assert.equal(ensureOrte(gyms, vorher.equip, settings).changed, false);
    }
  });

  test("respektiert die vollständige Abwahl nach Übernahme der alten Vorlage", () => {
    const vorher = { ...alt, studioLF1: true };
    const { gyms } = ensureOrte([vorher], vorher.equip, settings);
    assert.deepEqual(gyms[0], { ...vorher, nurLifeFitness: false });
    assert.equal(ensureOrte(gyms, vorher.equip, settings).changed, false);
  });

  test("Schalter nimmt eigene Modelle, sonst die 38, und bleibt nach dem Ausschalten aus", () => {
    const auswahl: GymProfile = { ...alt, equip: ["lf:ss-lp", "m_hacksquat", "db", "lf:ss-le"] };
    const aktiv = mitLifeFitnessModus(auswahl, true);
    assert.deepEqual(aktiv.equip, ["lf:ss-lp", "lf:ss-le"]);
    assert.deepEqual(mitLifeFitnessModus(alt, true).equip, STUDIO_LF1);
    assert.deepEqual(cleanEquip([...aktiv.equip, "machine", "cable", "db"], true), aktiv.equip);
    const inaktiv = mitLifeFitnessModus(aktiv, false);
    assert.deepEqual(inaktiv.equip, aktiv.equip);
    assert.notEqual(ortSignatur(aktiv), ortSignatur(inaktiv));
    const erweitert: GymProfile = { ...inaktiv, equip: [...inaktiv.equip, "db", "cable"] };
    assert.deepEqual(ensureOrte([erweitert], [], settings).gyms, [erweitert]);
  });

  test("der Life-Fitness-Modus greift auch bei ungefilterten Daten und an manuell gewählten Orten", () => {
    const ort: GymProfile = {
      id: "reise", name: "Reise", equip: ["lf:ss-lp", "bar", "cable", "m_hacksquat"], nurLifeFitness: true,
    };
    const hat = hasFuer(ort);
    for (const key of ["nur-life-fitness", "nur-geraete", "lf:ss-lp", "m_beinpresse"]) assert.ok(hat(key), key);
    for (const key of ["bar", "cable", "m_hacksquat"]) assert.ok(!hat(key), key);
    assert.deepEqual(ensureOrte([ort], [], settings).gyms[0], { ...ort, equip: ["lf:ss-lp"], nurGeraete: true });
    assert.ok(!hasFuer({ ...ort, nurLifeFitness: false })("nur-life-fitness"));
  });

  test("ein anderes Studio behält freie Gewichte, Bänder und Rücken-Reset", () => {
    const ort: GymProfile = { id: "reise", name: "Reisestudio", equip: ["db", "bands", "lf:ss-lp"] };
    const { gyms } = ensureOrte([ort, alt], [], { ...settings, activeGymId: ort.id, geraeteM1: false });
    assert.deepEqual(gyms[0], ort);
    const has = hasFuer(gyms[0]);
    assert.ok(reqOk(ex("leg_press"), has));
    assert.ok(reqOk(ex("goblet"), has));
    const reset = generateFallbackSession({ allLib: LIB, has, log: [], budgetMin: 30, variant: "reset" });
    const ids = reset.items.map((it) => it.exerciseId);
    assert.ok(ids.includes("birddog") && ids.includes("band_row"));
  });
});

describe("Studio · verfügbare Übungen", () => {
  test("nur Modelle der Auswahl, getrennte Varianten und passender Fokus", () => {
    const hier = kraft(STUDIO_EQUIP);
    assert.equal(hier.length, 36);
    for (const id of hier) assert.ok(modelleFuer(ex(id), STUDIO_EQUIP).length, id);
    for (const id of ["hack_squat", "row_machine", "calf_seated", "smith_squat", "bench_bar"])
      assert.ok(!hier.includes(id), id);
    assert.deepEqual(kraft(["lf:ss-lc", "lf:ss-slc"]), ["leg_curl", "seated_leg_curl"]);
    assert.deepEqual(kraft(["lf:splllp"]), ["linear_leg_press"]);
    assert.deepEqual(kraft(["lf:ss-cpx"]), ["dual_axis_press"]);
    assert.equal(modelleFuer(ex("pushdown"), STUDIO_EQUIP)[0].key, "lf:pwr-tri");
    const has = hasFuer({ equip: ["lf:ss-lp"], nurGeraete: true });
    const plan = generateFallbackSession({ allLib: LIB, has, log: [], budgetMin: 30 });
    assert.equal(plan.focus, "Quadrizeps");
    assert.deepEqual(plan.items.map((it) => it.exerciseId), ["leg_press"]);
  });

  test("Kombigeräte schalten gezielt frei, Abwahl berücksichtigt weitere passende Modelle", () => {
    assert.deepEqual(kraft(["lf:op-lr"]), ["cable_row", "lat_pulldown"]);
    assert.deepEqual(kraft(["lf:op-bt"]), ["curl_machine", "extension_machine"]);
    assert.deepEqual(kraft(["lf:pwr-tri"]), ["pushdown"]);
    assert.deepEqual(kraft(["lf:ss-haa", "lf:ss-had"]), ["hip_abduction", "hip_adduction"]);
    assert.deepEqual(kraft(["lf:ss-had"]), ["hip_adduction"]);
    assert.deepEqual(kraft(["lf:ss-adc"]), ["assisted_chin", "assisted_dip"]);
    assert.equal(ex("assisted_chin").weighted, false);
    assert.equal(reqOk(ex("cable_fly"), hasFuer({ equip: ["lf:pwr-2"] })), false);
    const flach = hasFuer({ equip: ["lf:lbr-of", "bar"] });
    assert.ok(reqOk(ex("bench_bar"), flach));
    assert.ok(!reqOk(ex("bench_incline"), flach));
    assert.ok(!reqOk(ex("bench_bar"), hasFuer({ equip: ["lf:lbr-of"] })));
  });

  test("Cardio bleibt manuell ergänzbar und lässt sich nur gegen vorhandene Zeitgeräte tauschen", () => {
    const plan = generateFallbackSession({ allLib: LIB, has: hasStudio, log: [], budgetMin: 45 });
    const cardio = addPoolFor(plan, LIB, hasStudio, []).filter((e) => e.pattern === "cardio");
    assert.deepEqual(cardio.map((e) => e.id), ["block_bike", "block_c_lauf", "block_c_cross", "block_c_treppe"]);
    const erweitert = addItem(plan, cardio[1]);
    const pool = swapPoolFor(erweitert, erweitert.items.at(-1)!.id, LIB, hasStudio, ["block_bike"]);
    assert.deepEqual(pool.map((e) => e.id), ["block_c_lauf", "block_c_cross", "block_c_treppe"]);
    assert.ok(!hasFuer({ equip: ["lf:symbio-runner"] })("bike"));
  });

  test("Zeit am Laufband steht in Minuten im Verlauf und zählt nicht zum Kraftvolumen", () => {
    const log = [einheit(0, [uebung("block_c_lauf", [satz("", 13)])])];
    const serie = seriesFor(log, "block_c_lauf");
    assert.ok(serie);
    assert.equal(serie.latest.label, "13 Min");
    assert.equal(fmtKennzahl(serie.kind, serie.best), "13 Min");
    assert.ok(weeklyMuscleVolume(log, LIB).every((m) => m.sets === 0));
  });
});
