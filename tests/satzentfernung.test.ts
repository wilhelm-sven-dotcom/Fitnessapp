import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  bereinigeSatzfolge, itemDone, kannSatzErgaenzen, reconcileEntries, satzWeniger,
  type ActiveSessionState,
} from "@/lib/active-session";
import { LIB } from "@/lib/exercises";
import { NEUTRAL_SCALE } from "@/lib/readiness";
import { setItemSets, swapItem } from "@/lib/session-model";
import { ex, satz, warm } from "./helfer";

const datum = "2026-03-19T13:00:00Z";
const brust = ex("chest_press_machine");
const offen = (kg: number) => ({ weight: String(kg), reps: "" });
const start = (): ActiveSessionState => ({
  session: {
    id: "test", date: datum.slice(0, 10), createdAt: datum, source: "atlas", schemaVersion: 1,
    name: "Test", focus: "", briefing: "",
    items: [brust.id, "row_machine"].map((exerciseId, i) => ({
      id: i ? "b" : "a", exerciseId, sets: 3, repLow: 8, repHigh: 12, why: "", intro: "",
    })),
  },
  currentIndex: 0, backSafe: false, startedAt: datum, schemaVersion: 1, phase: "exercise",
  entries: {
    a: [warm(15), { ...satz(50, 10, 2), erfasstAm: 100 }, offen(50), offen(52.5)],
    b: [offen(30), offen(30), offen(30)],
  },
});
const kuerzer = (st: ActiveSessionState) => {
  const session = satzWeniger(st, "a", brust)!;
  const entries = reconcileEntries(st.entries, st.session, session, {
    allLib: LIB, lastPerf: () => null, daysAgo: 0, scale: NEUTRAL_SCALE, weightStep: 2.5,
  });
  return { ...bereinigeSatzfolge(st, session), session, entries };
};

describe("Letzten offenen Arbeitssatz direkt entfernen", () => {
  it("behält alle Einträge und die laufende Satzpause, lässt sich wieder ergänzen", () => {
    const st = start();
    st.rest = { itemId: "a", setIdx: 1, endsAt: 1000, total: 90 };
    const alt = structuredClone(st);
    const zwei = kuerzer(st);
    assert.deepEqual(st, alt);
    assert.ok(zwei.session.edited);
    assert.deepEqual(zwei.entries.a, alt.entries.a.slice(0, 3));
    assert.deepEqual(zwei.entries.b, alt.entries.b);
    assert.equal(zwei.session.items[0].sets, 2);
    assert.equal(zwei.rest, st.rest);
    const eins = kuerzer(zwei);
    assert.deepEqual(eins.entries.a, alt.entries.a.slice(0, 2));
    assert.ok(itemDone(brust, eins.entries.a));
    assert.equal(eins.rest, st.rest);
    assert.equal(satzWeniger(eins, "a", brust), undefined);
    assert.ok(kannSatzErgaenzen(eins, "a", brust));
  });

  it("beendet einen Supersatz erst beim Kürzen auf einen Arbeitssatz", () => {
    const st = start();
    st.entries.a[1] = offen(50);
    st.session.supersatz = ["a", "b"];
    const zwei = kuerzer(st);
    assert.deepEqual(zwei.session.supersatz, ["a", "b"]);
    const eins = kuerzer(zwei);
    assert.equal(eins.session.supersatz, undefined);
    assert.equal(satzWeniger(eins, "a", brust), undefined);
    assert.deepEqual(eins.entries.a, [warm(15), offen(50)]);
  });

  it("nimmt nur den nicht mehr vorgesehenen Tipp und seine Pausenmessung zurück", () => {
    const st = start();
    const tipp = { satz: 2, von: 50, auf: 47.5, wdh: 8, min: 8, max: 12 };
    st.gewichtTipps = { a: [tipp], b: [tipp] };
    st.pauseGemessen = { itemId: "a", setIdx: 2, bis: 500, sek: 90 };
    const zwei = kuerzer(st);
    assert.deepEqual(zwei.gewichtTipps, st.gewichtTipps);
    assert.deepEqual(zwei.pauseGemessen, st.pauseGemessen);
    const eins = kuerzer(zwei);
    assert.deepEqual(eins.gewichtTipps, { b: [tipp] });
    assert.equal(eins.pauseGemessen, undefined);
    const neu = bereinigeSatzfolge(st, swapItem(st.session, "a", ex("pec_deck")));
    assert.deepEqual(neu.gewichtTipps, { b: [tipp] });
    assert.equal(neu.pauseGemessen, undefined);
  });

  it("arbeitet weder am falschen Gerät noch in Prüfungen, Cardio oder uneindeutigen Reihen", () => {
    const st = start();
    const pruefen = (s: ActiveSessionState) => assert.equal(satzWeniger(s, "a", brust), undefined);
    pruefen({ ...st, phase: "finish" });
    pruefen({ ...st, currentIndex: 1 });
    pruefen({ ...st, session: { ...st.session, variant: "exam" } });
    pruefen({ ...st, session: setItemSets(st.session, "a", 4) });
    pruefen({ ...st, rest: { itemId: "b", setIdx: 0, endsAt: 1000, total: 90 } });
    assert.equal(satzWeniger(st, "a", ex("block_c_lauf")), undefined);
    st.entries.a[3] = satz(50, 9);
    pruefen(st);
    st.entries.a[2] = satz(50, 10);
    pruefen(st);
  });
});
