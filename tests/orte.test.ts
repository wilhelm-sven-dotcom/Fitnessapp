/** Orte: Gewichtsstufe, ein Ort je Name (lib/orte.ts). */
import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { ensureOrte, freierOrtsname, gewichtsstufe, hasFuer, nurStudioOrt, ORT_STUDIO_ID, ORT_ZUHAUSE_ID, ortSignatur } from "@/lib/orte";
import { LIB, STUDIO_EQUIP, istGeraeteUebung, istHantelUebung } from "@/lib/exercises";
import { reqOk } from "@/lib/progression";
import { generateFallbackSession } from "@/lib/session-fallback";
import type { AppSettings, GymProfile } from "@/lib/types";

describe("Gewichtsstufe je Ort", () => {
  test("die Stufe des Orts gilt vor der allgemeinen", () => {
    assert.equal(gewichtsstufe({ weightStep: 5 }, { weightStep: 1.25 }), 5);
  });

  test("ohne eigene Stufe gilt die allgemeine aus den Einstellungen", () => {
    assert.equal(gewichtsstufe({}, { weightStep: 1.25 }), 1.25);
    assert.equal(gewichtsstufe(null, { weightStep: 5 }), 5);
  });

  test("Life Fitness startet mit 2,5 kg, unabhängig von früheren Orts- und Hantelstufen", () => {
    const settings = { weightStep: 1.25 };
    const studio = { nurLifeFitness: true, weightStep: 5 };
    assert.equal(gewichtsstufe(studio, settings), 2.5);
    assert.equal(gewichtsstufe({ nurLifeFitness: true }, settings), 2.5);
    assert.equal(gewichtsstufe({ ...studio, lifeFitnessWeightStep: -1 }, settings), 2.5);
    assert.equal(gewichtsstufe({ ...studio, nurLifeFitness: false }, settings), 5);
  });

  test("eine geänderte Maschinenstufe bleibt beim Wechsel des Modus separat", () => {
    const ort = { nurLifeFitness: true, weightStep: 1.25, lifeFitnessWeightStep: 5 };
    assert.equal(gewichtsstufe(ort, {}), 5);
    assert.equal(gewichtsstufe({ ...ort, nurLifeFitness: false }, {}), 1.25);
  });

  test("ohne beides und bei unbrauchbaren Werten gelten 2,5 kg", () => {
    assert.equal(gewichtsstufe(undefined, {}), 2.5);
    assert.equal(gewichtsstufe({ weightStep: 0 }, { weightStep: Number.NaN }), 2.5);
    assert.equal(gewichtsstufe({ weightStep: -5 }, {}), 2.5);
  });
});

describe("Nur im Studio trainieren", () => {
  const zuhause: GymProfile = { id: ORT_ZUHAUSE_ID, name: "Zuhause", equip: ["db", "rings", "bands"] };
  const studio: GymProfile = {
    id: ORT_STUDIO_ID, name: "Meine Halle", equip: STUDIO_EQUIP, nurGeraete: true, nurLifeFitness: true, studioLF1: true,
  };
  const settings = { orteM1: true, geraeteM1: true, activeGymId: zuhause.id } as AppSettings;
  const gyms = [zuhause, studio];

  test("aktiviert die Vorlage auch bei vorheriger Wahl von Zuhause, ohne andere Orte zu ändern", () => {
    const neu = ensureOrte(gyms, zuhause.equip, settings);
    assert.equal(neu.settings.activeGymId, studio.id);
    assert.deepEqual(neu.gyms, gyms);
    assert.equal(ensureOrte(neu.gyms, [], neu.settings).changed, false);
    assert.equal(nurStudioOrt(neu.gyms, neu.settings)?.studioHanteln, true);
    const frei = { ...settings, nurStudioId: null };
    assert.equal(nurStudioOrt(gyms, frei), undefined);
    assert.equal(ensureOrte(gyms, [], frei).settings.activeGymId, zuhause.id);
    assert.equal(nurStudioOrt([zuhause], { nurStudioId: studio.id }), undefined);
  });

  test("Hanteln und die gewählten LF-Bänke sind erlaubt, Fremdgeräte und freie Übungen bleiben aus", () => {
    const ort = nurStudioOrt(gyms, settings)!;
    const ids = LIB.filter((ex) => reqOk(ex, hasFuer(ort))).map((ex) => ex.id);
    for (const id of ["leg_press", "bench_db", "bench_bar", "preacher_curl", "military_seated"])
      assert.ok(ids.includes(id), id);
    for (const id of ["kb_row", "box_squat", "pushup", "ringrow", "band_row", "hack_squat", "decline_bar"])
      assert.ok(!ids.includes(id), id);
    const ohne = nurStudioOrt(gyms, { studioHanteln: false })!;
    assert.notEqual(ortSignatur(ort), ortSignatur(ohne));
    assert.ok(!LIB.some((ex) => reqOk(ex, hasFuer(ohne)) && istHantelUebung(ex)));
    assert.equal(ohne.equip.length, 38);
  });

  test("der lokale Einstieg mischt Maschinen und Hanteln und berücksichtigt deaktivierte Übungen", () => {
    const has = hasFuer(nurStudioOrt(gyms, settings)!);
    const plan = generateFallbackSession({ allLib: LIB, has, log: [], budgetMin: 45, disabled: ["bench_db"] });
    const exs = plan.items.map((it) => LIB.find((e) => e.id === it.exerciseId)!);
    assert.ok(exs.some(istGeraeteUebung) && exs.some(istHantelUebung));
    assert.ok(exs.every((e) => e.id !== "bench_db" && reqOk(e, has)));
  });
});

describe("Ein Ort je Name", () => {
  const fertig = { orteM1: true, geraeteM1: true, nurStudioId: null } as AppSettings;
  const alt: GymProfile = { id: "gym_abc", name: "Zuhause", equip: ["db", "bench"] };
  const vorbelegt: GymProfile = { id: ORT_ZUHAUSE_ID, name: "Zuhause", equip: ["db", "kb", "bar"] };
  const studio: GymProfile = { id: "gym_studio", name: "Studio", equip: ["cable"], nurGeraete: true };

  test("zwei „Zuhause“ mit verschiedenen Geräten: der aktive bleibt, mit seinen Geräten", () => {
    const r = ensureOrte([alt, studio, vorbelegt], [], { ...fertig, activeGymId: "gym_abc" });
    assert.deepEqual(r.gyms.map((g) => g.id), ["gym_abc", "gym_studio"]);
    assert.deepEqual(r.gyms[0].equip, ["db", "bench"]);
    assert.equal(r.settings.activeGymId, "gym_abc");
    assert.equal(r.changed, true);
  });

  test("ist der andere aktiv, bleibt der", () => {
    const r = ensureOrte([alt, studio, vorbelegt], [], { ...fertig, activeGymId: ORT_ZUHAUSE_ID });
    assert.deepEqual(r.gyms.map((g) => g.id), ["gym_studio", ORT_ZUHAUSE_ID]);
    assert.deepEqual(r.gyms[1].equip, ["db", "kb", "bar"]);
  });

  test("ist ein dritter Ort aktiv, bleibt der vorbelegte; „Mein Gym“ zählt als „Zuhause“", () => {
    const meinGym: GymProfile = { ...alt, name: "Mein Gym" };
    const r = ensureOrte([meinGym, studio, vorbelegt], [], { ...fertig, activeGymId: "gym_studio" });
    assert.deepEqual(r.gyms.map((g) => g.id), ["gym_studio", ORT_ZUHAUSE_ID]);
  });

  test("verschiedene Namen bleiben, ein zweiter Lauf ändert nichts mehr", () => {
    const r = ensureOrte([alt, studio], [], { ...fertig, activeGymId: "gym_abc" });
    assert.equal(r.gyms.length, 2);
    assert.deepEqual(r.gyms[0], alt);
    assert.equal(r.gyms[1].nurLifeFitness, true);
    assert.equal(ensureOrte(r.gyms, [], r.settings).changed, false);
  });

  test("neuer oder umbenannter Ort bekommt einen freien Namen", () => {
    assert.equal(freierOrtsname("Garage", [alt, studio]), "Garage");
    assert.equal(freierOrtsname("zuhause", [alt, studio]), "zuhause 2");
    assert.equal(freierOrtsname("Zuhause", [alt, { id: "x", name: "Zuhause 2" }]), "Zuhause 3");
    // Umbenennen auf den eigenen Namen ist kein Konflikt.
    assert.equal(freierOrtsname("Zuhause", [alt, studio], "gym_abc"), "Zuhause");
  });
});

describe("Signatur des Orts", () => {
  const ort: GymProfile = { id: "gym_zuhause", name: "Zuhause", equip: ["db", "bench"] };

  test("ohne ausgeblendete Übungen bleibt sie wie bisher", () => {
    assert.equal(ortSignatur(ort), "gym_zuhause|bench,db");
    assert.equal(ortSignatur(ort, []), ortSignatur(ort));
  });

  test("ändert sich mit der Auswahl im Katalog, die Reihenfolge ist egal", () => {
    const a = ortSignatur(ort, ["pushup", "plank"]);
    assert.notEqual(a, ortSignatur(ort));
    assert.equal(a, ortSignatur(ort, ["plank", "pushup"]));
    assert.notEqual(a, ortSignatur(ort, ["pushup"]));
    assert.notEqual(a, ortSignatur(ort, ["pushup", "crunch"]));
  });
});
