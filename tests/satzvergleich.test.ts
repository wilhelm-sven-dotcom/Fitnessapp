import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { satzFeedback } from "@/lib/atlas/satzfeedback";
import { STUDIO_EQUIP } from "@/lib/exercises";
import type { GymProfile, LoggedSession, SetEntry } from "@/lib/types";
import { einheit, ex, satz, uebung, warm } from "./helfer";

const brust = ex("chest_press_machine", { repLow: 8, repHigh: 12 });
const ort: GymProfile = { id: "gym_studio", name: "Studio", equip: STUDIO_EQUIP };
const offen = { weight: "50", reps: "" };
const saetze: SetEntry[] = [warm(15), satz(50, 11, 2), satz(50, 8, 1), offen];
const frei = { schonen: false, pruefung: false, wechsel: false, rekord: false };
function vorher(tage: number, wdh = 10) {
  const u = uebung(brust.id, [satz(47.5, 11, 2), satz(47.5, wdh, 1)]);
  return einheit(tage, [{ ...u, modell: "lf:ss-cp", note: "Griff A" }], { ortId: ort.id });
}
const log = () => [vorher(15), vorher(10), vorher(5)];
const vergleich = { ort, log: log(), hinweis: " Griff a " };
const rat = (sets: SetEntry[] = saetze, bisher: LoggedSession[] = log()) =>
  satzFeedback(brust, sets, 2, 2.5, { ...frei, vergleich: { ...vergleich, log: bisher } })!;

describe("ATLAS erkennt einen ungewohnt starken Rückgang im Training", () => {
  it("bietet bei kleiner Reserve trotz erreichtem Mindestziel sofort einen Schritt weniger und 30 s Pause an", () => {
    const daten = structuredClone(saetze);
    const feedback = rat(daten);
    assert.equal(feedback.vorschlag, 47.5);
    assert.equal(feedback.pausePlus, 30);
    assert.match(feedback.text, /3 Wdh.*3 ähnlichen Tagen/);
    assert.deepEqual(daten, saetze);
    const leichter = rat([...daten.slice(0, -1), { ...offen, weight: "45" }]);
    assert.equal(leichter.vorschlag, undefined);
    assert.equal(leichter.pausePlus, 30);
  });

  it("beachtet die Hantelstufe und vergleicht dieselben Satzpositionen nach dem Aufwärmen", () => {
    const hantel = ex("bench_db");
    const reihe = [warm(5), satz(20, 12, 3), satz(21.25, 10, 2)];
    const daten = [3, 9, 15].map(tage => einheit(tage, [
      uebung(hantel.id, [...reihe.slice(1), satz(21.25, 9, 1)]),
    ], { ortId: ort.id }));
    const feedback = satzFeedback(hantel, [...reihe, satz(21.25, 7, 0), { ...offen, weight: "21.25" }], 3, 1.25,
      { ...frei, vergleich: { log: daten, ort: { ...ort, equip: ["db", "bench"] } } });
    assert.equal(feedback?.pausePlus, 30);
    assert.equal(feedback?.vorschlag, 20);
  });

  it("nimmt einen korrigierten Satz sofort ernst und vermeidet Ratschläge bei lückenhaften oder ungleichen Vergleichen", () => {
    for (const korrigiert of [satz(50, 10, 1), satz(50, 8, 2), satz(50, 8), satz(52.5, 8, 1)]) {
      const feedback = rat([warm(15), saetze[1], korrigiert, offen]);
      assert.equal(feedback.pausePlus, undefined);
    }
    for (const opts of [{ schonen: true }, { pruefung: true }, { wechsel: true }]) {
      assert.equal(satzFeedback(brust, saetze, 2, 2.5, { ...frei, vergleich, ...opts })?.pausePlus, undefined);
    }
    assert.equal(rat(saetze.slice(0, -1)).pausePlus, undefined);
    assert.equal(rat([warm(15), offen, saetze[2], offen]).pausePlus, undefined);
  });

  it("vergleicht mindestens drei unterschiedliche, passende Tage und ignoriert unübliche Belastungen", () => {
    const aenderungen: Array<(s: LoggedSession) => void> = [
      s => { s.ortId = "anderes-studio"; },
      s => { delete s.exercises[0].modell; },
      s => { s.exercises[0].modell = "lf:ss-cpx"; },
      s => { s.exercises[0].note = "Griff B"; },
      s => { s.exercises[0].sets = [satz(40, 11, 2), satz(40, 10, 1)]; },
      s => { s.exercises[0].sets = [satz(50, 11, 3), satz(50, 10, 0)]; },
      s => { s.exercises[0].sets.shift(); },
      s => { delete s.exercises[0].sets[1].rir; },
      s => { s.isExam = true; },
      s => { s.isDeload = true; },
      s => { s.isBackReset = true; },
      s => { s.backTraffic = "yellow"; },
      s => { s.readiness = { back: 1, energy: 1, sleep: 2, score: 0.15 }; },
      s => { s.date = vorher(125).date; },
      s => { s.date = vorher(10).date; },
      s => { s.date = vorher(-1).date; },
    ];
    for (const aendere of aenderungen) {
      const daten = log();
      aendere(daten[0]);
      assert.equal(rat(saetze, daten).pausePlus, undefined);
    }
    const kurz = [...saetze];
    kurz[2] = { ...saetze[2], pauseDavorSek: 45 };
    const daten = log();
    daten[0].exercises[0].sets[1].pauseDavorSek = 120;
    assert.equal(rat(kurz, daten).pausePlus, undefined);
  });

  it("gewichtet den jüngsten Verlauf und verwirft häufige Rückgänge", () => {
    const aehnlich = [1, 2, 3, 4, 6, 7].map(n => vorher(n, 8));
    assert.equal(rat(saetze, [...log(), aehnlich[0]]).pausePlus, 30);
    assert.equal(rat(saetze, [...log(), ...aehnlich].reverse()).pausePlus, undefined);
  });
});
