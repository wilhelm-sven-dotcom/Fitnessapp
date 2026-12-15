import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { DEFAULT_EQUIP, LIB, MASCHINEN_KEYS, STUDIO_BISHER, STUDIO_EQUIP } from "@/lib/exercises";
import { fmtKennzahl, seriesFor } from "@/lib/exercise-series";
import {
  LIFE_FITNESS, STUDIO_LF1, ausBildkatalog, istModell, katalogNr, mitModellen, modellBild, modelleFuer, modellSuche,
} from "@/lib/life-fitness";
import { cleanEquip, ensureOrte, hasFuer, ortSignatur, ORT_STUDIO_ID } from "@/lib/orte";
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
    assert.deepEqual(STUDIO_EQUIP.filter(istModell), STUDIO_LF1);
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
    assert.deepEqual(cleanEquip(["machine", "lf:ss-lp", "lf:ss-lp", "lf:fehlend"]), [...MASCHINEN_KEYS, "lf:ss-lp"]);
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
    const neu = ensureOrte([alt], [], settings);
    assert.deepEqual(neu.gyms[0].equip, STUDIO_EQUIP);
    assert.equal(neu.gyms[0].weightStep, 5);
    assert.notEqual(ortSignatur(neu.gyms[0]), ortSignatur(alt));
    assert.equal(ensureOrte(neu.gyms, [], settings).changed, false);
    const bearbeitet = { ...neu.gyms[0], equip: STUDIO_BISHER };
    assert.deepEqual(ensureOrte([bearbeitet], [], settings).gyms, [bearbeitet]);
  });

  test("schont individuelle Studios, andere Orte und gelöschte Profile", () => {
    const andere = { ...alt, name: "Reise", id: "hotel" };
    const studio = { ...alt, equip: cleanEquip(["cable", "lf:ss-lp"]) };
    assert.deepEqual(ensureOrte([andere, studio], [], settings).gyms, [andere, studio]);
    assert.deepEqual(ensureOrte([andere], [], settings).gyms, [andere]);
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
