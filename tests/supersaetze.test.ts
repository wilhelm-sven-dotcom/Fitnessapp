import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  doneWorkSets,
  firstOpenWorkSet,
  nachPause,
  nextOpenItemIndex,
  nextSetPreview,
  partnerIndex,
  planZumStart,
  prefillEntries,
  satzpauseSek,
  vollePause,
  withDeload,
  type ActiveSessionState,
} from "@/lib/active-session";
import { LIB } from "@/lib/exercises";
import { NEUTRAL_SCALE, scaleFor } from "@/lib/readiness";
import { removeItem, setItemSets, swapItem, type DailySession } from "@/lib/session-model";
import {
  aktiverSupersatz,
  istGegenspieler,
  ordneSupersatz,
  supersatzErsparnisSek,
  supersatzVorschlag,
} from "@/lib/supersaetze";
import { ex, hasStudio, satz } from "./helfer";

const byId = new Map(LIB.map((e) => [e.id, e]));
const plan = (...ids: string[]): DailySession => ({
  id: "heute",
  name: "Kraft",
  focus: "",
  briefing: "",
  source: "manuell",
  schemaVersion: 1,
  date: "2026-03-16",
  createdAt: "2026-03-16T08:00:00Z",
  items: ids.map((exerciseId, i) => ({
    id: "i" + i,
    exerciseId,
    sets: 3,
    repLow: 8,
    repHigh: 12,
    intro: "",
    why: "",
  })),
});
const basis = plan("chest_press_machine", "leg_press", "cable_row");
const paar = { ...basis, supersatz: supersatzVorschlag(basis, LIB, 25) };
const ctx = {
  scale: NEUTRAL_SCALE,
  weightStep: 2.5,
  lastPerf: (id: string) => ({
    date: "2026-03-12",
    sets: [satz(id === "cable_row" ? 45 : 35, 10, 2)],
  }),
};
const start = (s: DailySession = paar): ActiveSessionState => {
  const session = planZumStart(s, LIB, hasStudio, NEUTRAL_SCALE, 25, false);
  const entries = prefillEntries(session, { ...ctx, allLib: LIB, daysAgo: 4 });
  return {
    session,
    entries,
    currentIndex: 0,
    backSafe: false,
    phase: "exercise",
    startedAt: "2026-03-16T08:00:00Z",
    schemaVersion: 1,
    supersatzBereit: true,
  };
};
const eintragen = (s: ActiveSessionState, rir = 2): ActiveSessionState => {
  const { id, exerciseId } = s.session.items[s.currentIndex];
  const setIdx = firstOpenWorkSet(s.entries[id]);
  assert.ok(setIdx >= 0, "kein offener Satz");
  const entries = {
    ...s.entries,
    [id]: s.entries[id].map((set, i) => (i === setIdx ? { ...set, reps: "10", rir } : set)),
  };
  const total = satzpauseSek({ ...s, entries }, id, ex(exerciseId), byId);
  return { ...s, entries, rest: { itemId: id, setIdx, total, endsAt: 1000 + total * 1000 } };
};

describe("Supersätze", () => {
  it("findet gezielte Gegenspieler in beiden Richtungen und priorisiert Brust und Rücken", () => {
    for (const [a, b] of [
      ["chest_press_machine", "cable_row"],
      ["dual_axis_press", "high_row"],
      ["bench_db", "chest_row_db"],
      ["leg_extension", "kneeling_curl"],
      ["shoulder_press_machine", "lat_pulldown"],
      ["curl_machine", "pushdown"],
      ["pec_deck", "reverse_fly_machine"],
    ]) {
      assert.ok(istGegenspieler(ex(a), ex(b)), a);
      assert.ok(istGegenspieler(ex(b), ex(a)), b);
    }
    const s = plan("leg_extension", "leg_curl", "row_machine", "chest_press_machine");
    assert.deepEqual(supersatzVorschlag(s, LIB, 30), ["i2", "i3"]);
    assert.deepEqual(supersatzVorschlag(s, LIB, 25, ["triceps"]), ["i0", "i1"]);
    assert.equal(supersatzVorschlag(s, LIB, 20, ["hamstrings", "back"]), undefined);
  });
  it("lässt schwere und ähnlich belastende Paarungen, Einzel- und Sonderpläne aus", () => {
    for (const [a, b] of [
      ["deadlift", "squat_bar"],
      ["bench_bar", "row_bar"],
      ["bench_db", "pec_deck"],
      ["leg_press", "leg_curl"],
      ["lat_pulldown", "cable_row"],
    ]) {
      assert.equal(istGegenspieler(ex(a), ex(b)), false);
    }
    assert.equal(supersatzVorschlag(paar, LIB, 31), undefined);
    assert.equal(
      supersatzVorschlag(
        paar,
        LIB.filter((e) => e.id !== "cable_row"),
        30,
      ),
      undefined,
    );
    for (const s of [
      { ...paar, variant: "exam" as const },
      { ...paar, variant: "reset" as const },
      { ...paar, completedAt: "2026-03-16" },
      setItemSets(paar, "i0", 1),
      { ...paar, items: paar.items.map((it) => ({ ...it, repLow: 4 })) },
    ]) {
      assert.equal(aktiverSupersatz(s, LIB), undefined);
      assert.equal(supersatzVorschlag(s, LIB, 30), undefined);
    }
  });
  it("verbindet nur ausdrücklich gewählte Übungen und trennt bei Schonbedarf oder Planänderung", () => {
    assert.equal(start(basis).session.supersatz, undefined);
    assert.equal(planZumStart(paar, LIB, hasStudio, NEUTRAL_SCALE, 25, false, false).supersatz, undefined);
    for (const [scale, min, schonen] of [
      [scaleFor("low"), 25, false],
      [withDeload(NEUTRAL_SCALE, true), 25, false],
      [NEUTRAL_SCALE, 45, false],
      [NEUTRAL_SCALE, 25, true],
    ] as const) {
      const s = planZumStart(paar, LIB, hasStudio, scale, min, schonen);
      assert.equal(s.supersatz, undefined);
      assert.equal(s.items.length, 3);
    }
    assert.equal(aktiverSupersatz(paar, LIB, ["biceps"]), undefined);
    assert.equal(aktiverSupersatz({ ...paar, supersatz: ["i0", "i0"] }, LIB), undefined);
    assert.equal(aktiverSupersatz(removeItem(paar, "i2"), LIB), undefined);
    assert.equal(aktiverSupersatz(swapItem(paar, "i2", ex("high_row")), LIB), undefined);
    assert.equal(
      ordneSupersatz({ ...paar, supersatz: ["i0", "fehlt"] }, LIB, true).supersatz,
      undefined,
    );
  });
  it("berücksichtigt beim Aufwärmen beide Muskeln und spart nur die längere Pause nach A", () => {
    const s = start();
    assert.deepEqual(
      s.session.items.map((i) => i.id),
      ["i0", "i2", "i1"],
    );
    assert.deepEqual(
      paar.items.map((i) => i.id),
      ["i0", "i1", "i2"],
    );
    assert.equal(firstOpenWorkSet(s.entries.i0), 2);
    assert.equal(firstOpenWorkSet(s.entries.i2), 2);
    assert.equal(doneWorkSets(s.entries), 0);
    assert.equal(supersatzErsparnisSek(s.session, byId), 270);
    assert.equal(
      supersatzErsparnisSek(s.session, byId, (id) => (id === "i0" ? 2 : 1)),
      90,
    );
    assert.equal(supersatzErsparnisSek(basis, LIB), 0);
    const beine = plan("leg_extension", "leg_curl");
    assert.equal(supersatzErsparnisSek({ ...beine, supersatz: ["i0", "i1"] }, LIB), 180);
  });
  it("wechselt A1 → B1 → A2 trotz Reload, trennt RIR und Last und öffnet anschließend den übrigen Plan", () => {
    let s = start();
    for (let i = 0; i < 6; i++) {
      const a = i % 2 === 0;
      const id = a ? "i0" : "i2";
      assert.equal(s.session.items[s.currentIndex].id, id);
      s = eintragen(s, a ? 2 : 1);
      assert.equal(s.rest?.total, a ? 30 : 120);
      const next = nextSetPreview(s, id, byId, ctx);
      assert.ok(next.kind === "satz");
      if (i < 5) {
        assert.equal(next.wechsel, true);
        assert.equal(next.gleich, false);
        assert.equal(next.weight, a ? "45" : "35");
        assert.equal(next.setNo, Math.floor((i + 1) / 2) + 1);
      } else {
        assert.equal(next.exName, ex("leg_press").name);
        assert.equal(next.wechsel, undefined);
      }
      s = nachPause(JSON.parse(JSON.stringify(s)), byId);
      assert.equal(s.rest, undefined);
    }
    assert.deepEqual(
      s.entries.i0.filter((x) => !x.warmup).map((x) => x.rir),
      [2, 2, 2],
    );
    assert.deepEqual(
      s.entries.i2.filter((x) => !x.warmup).map((x) => x.rir),
      [1, 1, 1],
    );
    assert.equal(doneWorkSets(s.entries), 6);
    assert.equal(nextOpenItemIndex(s, s.currentIndex, byId), 2);
  });
  it("bewahrt beim Trennen die eingetragenen Sätze und rechnet die bereits verstrichene Pause an", () => {
    const a = eintragen(start());
    const b = vollePause(a, byId);
    assert.equal(b.rest?.endsAt, 121000);
    assert.equal(b.rest?.total, 120);
    assert.equal(vollePause(b, byId), b);
    const ohne = nachPause({ ...b, session: ordneSupersatz(b.session, byId, false) }, byId);
    assert.equal(ohne.currentIndex, 0);
    assert.equal(ohne.entries, a.entries);
    assert.equal(doneWorkSets(ohne.entries), 1);
    assert.equal(eintragen(ohne).rest?.total, 120);
    assert.equal(nachPause({ ...a, currentIndex: 2 }, byId).currentIndex, 2);
  });
  it("lässt ungleiche Satzanzahlen einzeln auslaufen und überspringt keine offenen Sätze", () => {
    let s = start(setItemSets(paar, "i2", 2));
    for (let i = 0; i < 4; i++) s = nachPause(eintragen(s), byId);
    assert.equal(s.currentIndex, 0);
    assert.equal(partnerIndex(s, "i0", byId), null);
    assert.equal(eintragen(s).rest?.total, 120);
    const letzter = eintragen(s);
    assert.equal(nextOpenItemIndex(letzter, 0, byId), 2);
  });

  it("lässt auch vor einem Satz den manuellen Wechsel von B zur dritten Übung zu", () => {
    const st = start();
    assert.equal(nextOpenItemIndex(st, 0, byId), 1);
    assert.equal(nextOpenItemIndex(st, 1, byId), 2);
    assert.equal(nextOpenItemIndex(st, 2, byId), 0);
    const b = eintragen(nachPause(eintragen(st), byId));
    assert.equal(nextOpenItemIndex(b, 1, byId), 0);
  });
});
