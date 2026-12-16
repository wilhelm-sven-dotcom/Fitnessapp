import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { LIB, STUDIO_EQUIP } from "@/lib/exercises";
import { kraftprognose, kraftreihen, zielPasst, type Modellziel } from "@/lib/kraftziel";
import type { GymProfile, LoggedSession } from "@/lib/types";
import { TAG_MS } from "@/lib/zeit";

const activeGym: GymProfile = { id: "studio", name: "Studio", equip: STUDIO_EQUIP };
const ref = new Date("2026-03-19T13:00:00Z");
const ex = LIB.find(e => e.id === "chest_press_machine")!;
const ziel: Modellziel = { kg: 80, wdh: 10, ortId: activeGym.id, exId: ex.id, modell: "lf:ss-cp" };
const kontext = { activeGym, ref, exerciseNotes: { [ex.id]: "Sitz 4" } };
function reihe(abstand = 7): LoggedSession[] {
  return [65, 67.5, 70, 72.5, 75].map((kg, i) => ({
    date: new Date(ref.getTime() - (2 + (4 - i) * abstand) * TAG_MS).toISOString(),
    dayKey: "test", dayName: "Studio", focus: "", ortId: activeGym.id,
    exercises: [{
      id: ex.id, unit: "Wdh", name: ex.name, note: " SITZ  4", modell: ziel.modell,
      sets: [{ weight: String(kg), reps: "10", rir: 2 }],
    }],
  }));
}
const tage = (log: LoggedSession[]) => kraftreihen(log, activeGym.id, new Set([ex.id]), ref).get(ex.id)!;

describe("Persönliche Prognose", () => {
  test("berechnet +5 kg und die nächste Stufe aus dem tatsächlichen Rhythmus", () => {
    const p = kraftprognose(ex, tage(reihe()), { wdh: 10 }, 2.5, kontext);
    assert.equal(p.vorschlag, 80);
    assert.equal(p.naechsteStufe, 77.5);
    assert.deepEqual(p.stand.wochen, [1, 3]);
    assert.equal(p.stand.zeitraum, "24.03.26 – 07.04.26");
    assert.deepEqual(kraftprognose(ex, tage(reihe(14)), ziel, 2.5, kontext).stand.wochen, [3, 5]);
    assert.equal(kraftprognose(ex, tage(reihe()), { wdh: 10 }, 7.5, kontext).vorschlag, 82.5);
  });
  test("Zielerreichung und Korrektur ergeben sofort eine neue Vorschau", () => {
    const log = reihe();
    const s = log[4].exercises[0].sets[0];
    const aktuell = () => kraftprognose(ex, tage(log), { kg: 75, wdh: 10 }, 2.5, kontext);
    assert.equal(aktuell().stand.erreicht?.kg, 75);
    assert.deepEqual(aktuell().danach?.wochen, [1, 3]);
    s.weight = "72.5";
    assert.equal(aktuell().stand.erreicht, undefined);
    assert.equal(aktuell().danach, undefined);
    assert.equal(aktuell().vorschlag, 77.5);
    s.reps = "9";
    assert.equal(aktuell().stand.wochen, undefined);
  });
  test("trennt neues Gerät, uneindeutige Modelle und geänderte Ausführung", () => {
    const alt: GymProfile = { ...activeGym, equip: ["lf:op-cp"] };
    assert.equal(zielPasst(ziel, ex, activeGym), true);
    assert.equal(zielPasst(ziel, ex, alt), false);
    assert.equal(zielPasst({ ...ziel, modell: undefined }, ex, alt), true);
    for (const extra of [
      { activeGym: alt }, { exerciseNotes: { [ex.id]: "Sitz 5" } },
      { activeGym: { ...alt, equip: [...alt.equip, ...activeGym.equip] } },
    ]) {
      const p = kraftprognose(ex, tage(reihe()), ziel, 2.5, { ...kontext, ...extra });
      assert.equal(p.stand.wochen, undefined);
      assert.equal(p.best, undefined);
      assert.match(p.stand.hinweis, /Gerät|Ausführungsnotiz/);
    }
  });
  test("schont auch indirekt belastete Muskeln, bei Plateau und niedriger Tagesform", () => {
    const t = tage(reihe());
    const pause = kraftprognose(ex, t, ziel, 2.5, { ...kontext, geschont: ["triceps"] });
    assert.match(pause.stand.hinweis, /Schonung/);
    assert.equal(pause.stand.zeitraum, undefined);
    const plateau = kraftprognose(ex, t, ziel, 2.5, { ...kontext, plateaus: [{ exId: ex.id }] });
    assert.match(plateau.stand.hinweis, /Plateau/);
    assert.equal(plateau.stand.wochen, undefined);
    const leicht = kraftprognose(ex, t, ziel, 2.5, {
      ...kontext, todayReadiness: { sleep: 1, energy: 1, back: 1, score: 0.1 },
    });
    assert.match(leicht.stand.hinweis, /Tagesform/);
    assert.equal(leicht.stand.wochen, undefined);
  });
  test("zeigt bei fehlenden Werten oder fallenden Wiederholungen keine Hochrechnung", () => {
    const log = reihe();
    log[0].exercises[0].sets[0].reps = "14";
    assert.equal(kraftprognose(ex, tage(log), ziel, 2.5, kontext).stand.wochen, undefined);
    assert.match(kraftprognose(ex, [], ziel, 2.5, kontext).stand.hinweis, /Noch keine Einträge/);
    assert.equal(kraftprognose(ex, tage(log.slice(-3)), ziel, 2.5, kontext).stand.wochen, undefined);
  });
});
