import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { korrigiereSatz, ohneGewichtsTipp, type ActiveSessionState } from "@/lib/active-session";
import { gespeicherteGewichtTipps, gewichtsBilanzen } from "@/lib/atlas/gewichtstipps";
import { folgeGewicht, satzFeedback } from "@/lib/atlas/satzfeedback";
import { LIB, STUDIO_EQUIP } from "@/lib/exercises";
import { korrigiereVerlauf } from "@/lib/verlauf-korrektur";
import type { LoggedSession } from "@/lib/types";
import { einheit, ex, satz, uebung, warm } from "./helfer";

const ort = { id: "studio", name: "Studio", equip: STUDIO_EQUIP };
const presse = ex("chest_press_machine", { repLow: 8, repHigh: 12 });
const tipp = { satz: 2, von: 50, auf: 52.5, wdh: 12, reserve: 3, min: 8, max: 12 };
const stand = (): ActiveSessionState => ({
  session: { id: "kraft", date: "2026-03-19", source: "manuell", schemaVersion: 1,
    name: "Studio", focus: "", briefing: "", createdAt: "2026-03-19T13:00:00Z",
    items: [{ id: "a", exerciseId: presse.id, sets: 2, repLow: 8, repHigh: 12, why: "", intro: "" }] },
  currentIndex: 0, backSafe: false, startedAt: "2026-03-19T13:00:00Z", schemaVersion: 1,
  phase: "exercise", entries: { a: [warm(15), satz(50, 12, 3), { weight: "50", reps: "" }] },
});
function tag(tage: number, reps = 7, rir = 1) {
  return einheit(tage, [{
    ...uebung(presse.id, [warm(10), satz(50, 12, 3), satz(52.5, reps, rir)]),
    modell: "lf:ss-cp", gewichtTipps: [tipp],
  }], { ortId: ort.id });
}
const lernen = (log: LoggedSession[]) => satzFeedback(presse, stand().entries.a, 1, 2.5,
  { schonen: false, pruefung: false, wechsel: false, rekord: false, vergleich: { log, ort } });
const bilanz = (log: LoggedSession[]) => gewichtsBilanzen(log, LIB, ort, {});

describe("ATLAS prüft seine Gewichtsempfehlungen", () => {
  it("zählt nur ausdrücklich übernommene, tatsächlich ausgeführte Folgesätze", () => {
    const manuell = folgeGewicht(stand(), "a", 2, 52.5);
    assert.equal(manuell.gewichtTipps, undefined);
    const atlas = folgeGewicht(stand(), "a", 2, 52.5, true);
    assert.deepEqual(atlas.gewichtTipps?.a, [tipp]);
    assert.deepEqual(gespeicherteGewichtTipps(atlas, "a"), []);
    assert.deepEqual(folgeGewicht(atlas, "a", 2, 55).gewichtTipps, {});
    assert.deepEqual(ohneGewichtsTipp(atlas, "a", 2).gewichtTipps, {});
    atlas.entries.a[2] = satz(52.5, 9, 2);
    assert.deepEqual(gespeicherteGewichtTipps(atlas, "a"), [tipp]);
    for (const korrigiert of [
      korrigiereSatz(atlas, "a", 1, null),
      korrigiereSatz(atlas, "a", 1, satz(50, 9, 1)),
      korrigiereSatz(atlas, "a", 2, satz(45, 9, 2)),
    ]) assert.deepEqual(gespeicherteGewichtTipps(korrigiert, "a"), []);
  });

  it("empfiehlt nach zwei verfehlten Versuchen an verschiedenen Tagen zunächst keine Steigerung", () => {
    assert.equal(lernen([])?.vorschlag, 52.5);
    assert.equal(lernen([tag(2), tag(2)])?.vorschlag, 52.5);
    assert.equal(lernen([tag(2), tag(5, 8, 0)])?.vorschlag, undefined);
    assert.match(lernen([tag(5), tag(2)])!.text, /Bleib bei 50/);
    const log = [tag(3), tag(8), tag(1, 9, 2)];
    assert.equal(lernen(log)?.vorschlag, 52.5);
    assert.equal(bilanz(log)[0].erfolge, 1);
    assert.equal(bilanz(log)[0].tage.length, 3);
  });

  it("vergleicht nur passende Geräte, Orte, Hilfsmittel, Satzpositionen und Gewichtsschritte", () => {
    const aenderungen: Array<(s: LoggedSession) => void> = [
      s => { s.ortId = "andere"; },
      s => { s.exercises[0].modell = "lf:ss-cpx"; },
      s => { s.exercises[0].note = "Band"; },
      s => { s.exercises[0].sets.unshift(satz(50, 9, 2)); },
      s => { s.exercises[0].sets[2].weight = "55"; },
      s => { delete s.exercises[0].sets[2].rir; },
      s => { s.isDeload = true; },
      s => { s.backTraffic = "red"; },
    ];
    for (const aendern of aenderungen) {
      const fremd = tag(5);
      aendern(fremd);
      assert.equal(lernen([tag(1), fremd])?.vorschlag, 52.5);
      assert.deepEqual(bilanz([fremd]), []);
    }
    assert.equal(lernen([tag(2), tag(50)])?.vorschlag, 52.5);
  });

  it("berechnet korrigierte Ergebnisse neu und entfernt Zuschreibungen bei gelöschten Sätzen", () => {
    const alt = tag(2);
    const korrigiert = korrigiereVerlauf([alt], { einheit: alt, uebungIndex: 0, satzIndex: 2 },
      satz(52.5, 10, 2), LIB)!;
    assert.equal(bilanz(korrigiert)[0].erfolge, 1);
    const ohne = korrigiereVerlauf(korrigiert, { einheit: korrigiert[0], uebungIndex: 0, satzIndex: 1 },
      null, LIB)!;
    assert.equal(ohne[0].exercises[0].gewichtTipps, undefined);
    assert.deepEqual(bilanz(ohne), []);
  });
});
