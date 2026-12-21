import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { korrigiereSatz, type ActiveSessionState } from "@/lib/active-session";
import { folgeGewicht, satzFeedback } from "@/lib/atlas/satzfeedback";
import { buildSessionTranscript } from "@/lib/atlas/transcript";
import { ex, satz, warm } from "./helfer";

const brust = ex("chest_press_machine", { repLow: 8, repHigh: 12 });
const frei = { schonen: false, wechsel: false, pruefung: false, rekord: false };
const offen = { weight: "50", reps: "" };
const stand: ActiveSessionState = {
  session: { id: "heute", date: "2026-03-19", source: "manuell", schemaVersion: 1,
    name: "Kraft", focus: "", briefing: "", createdAt: "2026-03-19T13:00:00Z",
    items: [{ id: "a", exerciseId: brust.id, sets: 3, repLow: 8, repHigh: 12, why: "", intro: "" }] },
  currentIndex: 0, backSafe: false, startedAt: "2026-03-19T13:00:00Z", schemaVersion: 1,
  phase: "exercise", entries: { a: [warm(15), satz(50, 6, 0), offen, offen] },
  rest: { itemId: "a", setIdx: 1, total: 120, endsAt: 123000, beginn: 3000 },
};
describe("ATLAS in der Satzpause", () => {
  it("urteilt sofort anhand des tatsächlichen Satzes und der Einstellung des Geräts", () => {
    const rat = (w: number, n: number, rir?: number, step = 2.5) =>
      satzFeedback(brust, [satz(w, n, rir), { weight: String(w), reps: "" }], 0, step, frei);
    assert.equal(rat(50, 6)?.vorschlag, 47.5);
    assert.equal(rat(50, 10, 0)?.vorschlag, 47.5);
    assert.equal(rat(50, 8, 2)?.vorschlag, undefined);
    assert.equal(rat(50, 11, 4)?.vorschlag, undefined);
    assert.equal(rat(50, 12)?.vorschlag, undefined);
    assert.equal(rat(50, 12, 3)?.vorschlag, 52.5);
    assert.equal(rat(20, 12, 4, 1.25)?.vorschlag, 21.25);
    assert.equal(rat(20, 12, 4)?.vorschlag, undefined);
    assert.equal(rat(2.5, 6, 0)?.vorschlag, undefined);
  });
  it("gibt ohne Reserve ein konkretes Ziel und passt es nach der Bewertung an", () => {
    const rat = (wdh: number, rir?: number, folge = offen) =>
      satzFeedback(brust, [satz(50, wdh, rir), folge], 0, 2.5, frei)!;
    assert.deepEqual(rat(12).schritt, { richtung: "Halten", kg: 50, wdh: 12, wann: "satz" });
    assert.match(rat(12).text, /Reserve/);
    assert.deepEqual(rat(12, 3).schritt, { richtung: "Erhöhen", kg: 52.5, wdh: 8, wann: "satz" });
    assert.deepEqual(rat(10, 0).schritt, { richtung: "Senken", kg: 47.5, wdh: 8, wann: "satz" });
    assert.equal(rat(10, 3).schritt?.wdh, 11);
    assert.equal(rat(10, 2).schritt?.wdh, 10);
    assert.equal(rat(11, 0, { ...offen, weight: "45" }).vorschlag, undefined);
    assert.equal(rat(11, 0, { ...offen, weight: "45" }).schritt?.kg, 45);
    assert.equal(rat(12, 3).ziel?.wdh, 12, "vor der Übernahme weiter die eingestellte Last");
    const uebernommen = rat(12, 3, { ...offen, weight: "52.5" });
    assert.equal(uebernommen.vorschlag, undefined);
    assert.deepEqual(uebernommen.ziel, { index: 1, kg: 52.5, wdh: 8 });
    assert.deepEqual(uebernommen.schritt, rat(12, 3).schritt);
  });
  it("bietet nach erfolgreicher Erhöhung die neue Last für genau einen weiteren Satz an", () => {
    const st = { ...stand, entries: { a: [warm(15), satz(50, 12, 3), offen, offen] } };
    const neu = folgeGewicht(st, "a", 2, 52.5, true);
    const opts = { ...frei, tipps: neu.gewichtTipps?.a };
    const daten = [...neu.entries.a];
    daten[2] = satz(52.5, 10, 2);
    assert.deepEqual(satzFeedback(brust, daten, 2, 2.5, opts)?.schritt,
      { richtung: "Halten", kg: 52.5, wdh: 10, wann: "satz" });
    assert.equal(satzFeedback(brust, daten, 2, 2.5, opts)?.vorschlag, 52.5);
    assert.equal(satzFeedback(brust, daten, 2, 2.5, { ...opts, schonen: true })?.vorschlag, undefined);
    daten[3] = { ...offen, weight: "45" };
    assert.equal(satzFeedback(brust, daten, 2, 2.5, opts)?.schritt?.kg, 45);
  });
  it("erklärt die nächste Einheit aus der ganzen Übung und achtet auf die Schonung", () => {
    const rat = (sets: typeof stand.entries.a, schonen = false) =>
      satzFeedback(brust, sets, sets.length - 1, 2.5, { ...frei, schonen })!;
    const oben = [warm(20), satz(50, 12, 2), satz(50, 12, 2), satz(50, 12, 1)];
    assert.deepEqual(rat(oben).schritt, { richtung: "Erhöhen", kg: 52.5, wdh: 8, wann: "training" });
    assert.equal(rat(oben).vorschlag, undefined);
    assert.equal(rat(oben, true).schritt?.richtung, "Halten");
    assert.equal(rat([satz(50, 9, 1), satz(50, 12, 4)]).schritt?.kg, 50);
    assert.equal(rat([satz(50, 7, 1), satz(50, 6, 0)]).schritt?.kg, 47.5);
    assert.equal(rat([satz(50, 12, 4), satz(50, 6, 0)]).schritt?.richtung, "Senken");
    assert.equal(rat([satz("", 10)]).schritt, undefined);
  });
  it("ändert beim Wechsel nur die Information und nie das Partnergewicht", () => {
    const rat = satzFeedback(brust, [satz(50, 12, 4), offen], 0, 2.5, { ...frei, wechsel: true })!;
    assert.equal(rat.schritt?.wann, "rueckkehr");
    assert.equal(rat.ziel, undefined);
    assert.equal(rat.vorschlag, undefined);
    const grob = satzFeedback(brust, [satz(20, 12, 4), { ...offen, weight: "20" }], 0, 2.5, frei)!;
    assert.match(grob.text, /Sprung/);
    assert.equal(grob.schritt?.richtung, "Halten");
  });
  it("schützt Schonung, Tests, Supersatzpartner und den letzten Satz", () => {
    const geschafft = satz(50, 12, 4);
    for (const opts of [{ schonen: true }, { pruefung: true }, { wechsel: true }]) {
      assert.equal(satzFeedback(brust, [geschafft, offen], 0, 2.5, { ...frei, ...opts })?.vorschlag, undefined);
    }
    assert.equal(satzFeedback(brust, [geschafft], 0, 2.5, frei)?.ziel, undefined);
    assert.equal(satzFeedback(brust, [offen, geschafft, offen], 1, 2.5, frei)?.ziel, undefined);
    assert.equal(satzFeedback(brust, [warm(20), offen], 0, 2.5, frei), null);
    assert.equal(satzFeedback(ex("plank"), [satz("", 40), offen], 0, 2.5, frei)?.ziel, undefined);
    const hilfe = satzFeedback(ex("assisted_chin"), stand.entries.a, 1, 2.5, frei);
    assert.match(hilfe!.text, /Gegengewicht/);
    assert.equal(hilfe?.ziel, undefined);
  });
  it("übernimmt ausschließlich den offenen Folgesatz, ohne die Uhr zu ändern", () => {
    const neu = folgeGewicht(stand, "a", 2, 47.5);
    assert.equal(neu.entries.a[2].weight, "47.5");
    assert.equal(neu.rest, stand.rest);
    assert.equal(neu.entries.a[1], stand.entries.a[1]);
    assert.equal(neu.entries.a[3], stand.entries.a[3]);
    for (const i of [0, 1, 3]) assert.equal(folgeGewicht(stand, "a", i, 48), stand);
    assert.equal(folgeGewicht(stand, "a", 2, NaN), stand);
  });
  it("ersetzt beim Korrigieren alte Werte auch im Transkript, ohne neu zu zählen", () => {
    const neu = korrigiereSatz(stand, "a", 1, satz(40, 12, 4));
    assert.equal(neu.rest, stand.rest);
    assert.equal(neu.entries.a.length, 4);
    assert.equal(satzFeedback(brust, neu.entries.a, 1, 2.5, frei)?.vorschlag, 42.5);
    const text = buildSessionTranscript({ state: neu, allLib: [brust], itemId: "a", setIdx: 1,
      records: new Map(), exerciseNotes: {} });
    assert.match(text, /40 kg × 12 Wdh, RIR 4/);
    assert.doesNotMatch(text, /50 kg|RIR 0/);
    const geloescht = korrigiereSatz(neu, "a", 1, null);
    assert.equal(geloescht.rest, undefined);
    assert.deepEqual(geloescht.entries.a, [warm(15), { weight: "", reps: "" }, offen, offen]);
    assert.equal(satzFeedback(brust, geloescht.entries.a, 1, 2.5, frei), null);
  });
});
