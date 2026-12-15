import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { LIB, MASCHINEN_KEYS, STUDIO_BISHER, STUDIO_EQUIP } from "@/lib/exercises";
import { STUDIO_LF1, durchModelleAbgedeckt, istModell, mitModellen } from "@/lib/life-fitness";
import { cleanEquip, ensureOrte, geraeteLabels, hasFuer } from "@/lib/orte";
import { reqOk } from "@/lib/progression";
import type { AppSettings, EquipKey, GymProfile } from "@/lib/types";

function uebungen(equip: EquipKey[]) {
  const hat = hasFuer({ equip });
  return LIB.filter((e) => reqOk(e, hat)).map((e) => e.id);
}

describe("Ausstattung ohne doppelte Maschinen", () => {
  test("alle 38 Studiomodelle bleiben erhalten, zusätzlich nur die fehlende Hack-Squat", () => {
    const abgedeckt = durchModelleAbgedeckt(STUDIO_EQUIP);
    assert.deepEqual(MASCHINEN_KEYS.filter((k) => !abgedeckt(k)), ["m_hacksquat"]);
    const gemischt = mitModellen(STUDIO_BISHER, STUDIO_LF1, false);
    assert.deepEqual(gemischt.filter(istModell), STUDIO_LF1);
    assert.deepEqual(gemischt.filter((k) => !istModell(k)), ["db", "kb", "bar", "pullup", "bands", "box", "m_hacksquat"]);
    assert.deepEqual(cleanEquip([...STUDIO_EQUIP, "machine", "cable", "bench", "bike"]), [...STUDIO_EQUIP, "m_hacksquat"]);
    assert.deepEqual(geraeteLabels([...STUDIO_EQUIP, "cable", "m_beinpresse", "m_waden"]), geraeteLabels(STUDIO_EQUIP));
  });

  test("Kombigeräte ersetzen nur abgedeckte Einträge, auch bei Modellwechsel", () => {
    const vorher: EquipKey[] = ["m_brustpresse", "m_schulterpresse", "m_beinpresse", "rings", "lf:ss-lp"];
    const neu = mitModellen(vorher, ["lf:op-mp"], false);
    assert.deepEqual(neu, ["m_beinpresse", "rings", "lf:op-mp"]);
    assert.deepEqual(mitModellen(neu, [], false), ["m_beinpresse", "rings"]);
    assert.equal(durchModelleAbgedeckt([])("m_brustpresse"), false);
  });

  test("ähnliche Stationen ersetzen die pauschalen Einträge, jede Anleitung passt zum konkreten Modell", () => {
    const modelle: EquipKey[] = ["lf:pwr-row", "lf:ss-ce", "lf:ss-slc", "lf:splllp", "lf:ss-cpx", "lf:ss-be"];
    const neu = cleanEquip(["m_rudern", "m_waden", "m_beinbeuger", "m_beinpresse", "m_brustpresse", "m_rueckenstrecker", ...modelle]);
    assert.deepEqual(neu, modelle);
    const ids = uebungen(neu);
    for (const id of ["row_machine", "calf_seated", "leg_curl", "leg_press", "back_ext"]) assert.ok(!ids.includes(id), id);
    for (const id of ["cable_row", "calf_extension", "seated_leg_curl", "linear_leg_press", "dual_axis_press", "seated_back_extension"])
      assert.ok(ids.includes(id), id);
    const beide = uebungen(cleanEquip([...neu, "lf:ss-rw", "lf:splcalf"]));
    assert.ok(beide.includes("row_machine") && beide.includes("calf_seated"));
    assert.deepEqual(cleanEquip(["m_rudern", "lf:heat"]), ["m_rudern", "lf:heat"]);
  });

  test("Kabelzug und Bank bleiben bei Teilabdeckung, bei voller Abdeckung bleibt jede Übung möglich", () => {
    for (const einzeln of ["lf:pwr-2", "lf:pwr-cross", "lf:op-lr", "lf:lbr-of", "lf:lbr-oi", "lf:lbr-om"]) {
      const mitExtras = ["cable", "bench", einzeln];
      assert.deepEqual(cleanEquip(mitExtras), mitExtras);
    }
    const voll: EquipKey[] = ["bar", "db", "lf:pwr-cross", "lf:op-lr", "lf:lbr-of", "lf:lbr-oi"];
    const mitExtras: EquipKey[] = ["cable", "bench", ...voll];
    assert.deepEqual(cleanEquip(mitExtras), voll);
    assert.deepEqual(uebungen(voll), uebungen(mitExtras));
    assert.deepEqual(cleanEquip(["bench", "lf:lbr-ma"]), ["lf:lbr-ma"]);
  });

  test("beim Laden oder Import wird jeder Ort separat und nur einmal bereinigt", () => {
    const settings = { orteM1: true, geraeteM1: true, activeGymId: "studio" } as AppSettings;
    const studio: GymProfile = {
      id: "studio", name: "Studio", equip: ["db", "m_beinpresse", "lf:ss-lp", "bike"], nurGeraete: true, weightStep: 5,
    };
    const zuhause: GymProfile = { id: "home", name: "Zuhause", equip: ["m_beinpresse", "bike"] };
    const neu = ensureOrte([studio, zuhause], studio.equip, settings);
    assert.equal(neu.changed, true);
    assert.deepEqual(neu.gyms, [{ ...studio, equip: ["db", "lf:ss-lp", "bike"] }, zuhause]);
    assert.equal(ensureOrte(neu.gyms, neu.gyms[0].equip, neu.settings).changed, false);
    assert.deepEqual(ensureOrte([], studio.equip, settings).gyms[0].equip, neu.gyms[0].equip);
  });

  test("ein unvollständiges Backup überschreibt die Modellauswahl nicht mit einer alten Geräteliste", () => {
    const studio: GymProfile = { id: "studio", name: "Studio", equip: [...STUDIO_EQUIP, "rings", "m_brustpresse"] };
    const neu = ensureOrte([studio], ["db"], { activeGymId: studio.id } as AppSettings);
    assert.deepEqual(neu.gyms[0].equip, [...STUDIO_EQUIP, "rings"]);
    assert.equal(neu.settings.orteM1, true);
  });
});
