import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { athletePersona, effectiveProfile } from "@/lib/athlete";
import type { AppSettings, Muscle } from "@/lib/types";

const settings: AppSettings = { timeBudgetMin: 45, autoregOn: true };

describe("Persönlicher Muskelfokus", () => {
  it("plant ohne Auswahl auch bei alten Profilen ausgewogen", () => {
    for (const athleteProfile of [undefined, {}, { fokusMuskeln: [] }]) {
      const profil = effectiveProfile({ ...settings, athleteProfile });
      assert.deepEqual(profil.fokusMuskeln, []);
      assert.doesNotMatch(athletePersona(profil), /Bevorzuge/);
    }
  });

  it("übernimmt die ersten zwei unterschiedlichen gültigen Gruppen eines Imports", () => {
    const daten = [null, "glutes", "glutes", "toString", "chest", "back"];
    const profil = effectiveProfile({
      ...settings,
      athleteProfile: { fokusMuskeln: Object.freeze(daten) as unknown as Muscle[] },
    });
    assert.deepEqual(profil.fokusMuskeln, ["glutes", "chest"]);
    assert.match(athletePersona(profil), /Bevorzuge Gesäß und Brust/);
  });

  it("ignoriert ungültige Daten statt eine Muskelgruppe zu erfinden", () => {
    const profil = effectiveProfile({
      ...settings,
      athleteProfile: { fokusMuskeln: "chest" as unknown as Muscle[] },
    });
    assert.deepEqual(profil.fokusMuskeln, []);
  });

  it("übermittelt Fokus und Schonung auch bei einem vollständig ausgefüllten Profil", () => {
    const profil = effectiveProfile({
      ...settings,
      athleteProfile: {
        sex: "w",
        age: 48,
        heightCm: 185,
        bodyweightKg: 78.5,
        experience: "fortgeschritten",
        goals: ["aufbau", "optik", "kraft"],
        fokusMuskeln: ["hamstrings", "adductors"],
        injuries: ["rücken", "knie", "schulter", "ellbogen", "handgelenk"],
      },
    });
    const persona = athletePersona(profil, "Alexandra");
    assert.match(persona, /unterer Rücken/);
    assert.match(persona, /Beinrückseite und Adduktoren.*Erholung.*Ausstattung/);
    assert.match(persona, /Schonung geht vor/);
    assert.ok(persona.length <= 400, "ATLAS kürzt die Profilzeile auf 400 Zeichen");
  });
});
