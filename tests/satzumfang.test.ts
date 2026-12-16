import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { reconcileEntries, type ActiveSessionState } from "@/lib/active-session";
import { restVorschlag } from "@/lib/atlas/weitertrainieren";
import type { UmfangKontext } from "@/lib/atlas/satzumfang";
import { LIB, STUDIO_EQUIP } from "@/lib/exercises";
import { ortSignatur } from "@/lib/orte";
import { NEUTRAL_SCALE } from "@/lib/readiness";
import { setItemSets } from "@/lib/session-model";
import type { GymProfile, LoggedSession } from "@/lib/types";
import { einheit, satz, uebung, warm } from "./helfer";

const ort: GymProfile = { id: "gym_studio", name: "Studio", equip: STUDIO_EQUIP };
const byId = new Map(LIB.map(e => [e.id, e]));
const id = "chest_press_machine";
const datum = "2026-03-19T13:00:00Z";
const offen = () => ({ weight: "50", reps: "" });
const start = (live = false): ActiveSessionState => ({
  session: {
    id: "test", date: datum.slice(0, 10), createdAt: datum, source: "atlas", schemaVersion: 1,
    name: "Test", focus: "", briefing: "", ort: { id: ort.id, name: ort.name, sig: ortSignatur(ort) },
    items: [{ id: "p", exerciseId: id, sets: 3, repLow: 8, repHigh: 12, why: "", intro: "" }],
  },
  currentIndex: 0, backSafe: false, startedAt: datum, schemaVersion: 1, phase: "exercise",
  entries: { p: [warm(15), warm(30), live ? satz(50, 10, 2) : offen(), live ? satz(50, 6, 0) : offen(), offen()] },
});

function tag(alter: number, letzteWdh = 6): LoggedSession {
  const brust = uebung(id, [warm(20), satz(50, 10, 2), satz(50, 9, 1), satz(50, letzteWdh, 0)]);
  return einheit(0, [{ ...brust, modell: "lf:ss-cp", note: "Griff A" }], {
    ortId: ort.id, date: new Date(Date.parse(datum) - alter * 86400000).toISOString(),
  });
}
const log = (letzteWdh = 6) => [tag(12, letzteWdh), tag(4, letzteWdh), tag(8, letzteWdh)];
const rat = (st: ActiveSessionState, data: Partial<UmfangKontext> = {}) => restVorschlag(st, byId,
  { ort, log: log(), notizen: { [id]: " Griff a " }, ...data });

describe("ATLAS erkennt wiederholt schwache Schlusssätze", () => {
  it("nennt Bereich, Zahl der Beobachtungen und konkreten Anlass, kürzt nie automatisch", () => {
    const st = start();
    const daten = [...log(), tag(16, 8)];
    const original = structuredClone([st, daten]);
    const v = rat(st, { log: daten })!;
    assert.match(v.begruendung!, /4 vergleichbaren Tagen.*2–3 Sätze.*3 davon.*Satz 3 unter 8 Wdh/);
    assert.deepEqual([st, daten], original);
    assert.equal(v.fertig, 0);
    assert.equal(v.ziel.id, "p");
    st.belastungGeprueft = [v.key];
    assert.equal(rat(st), undefined);
    assert.equal(rat({ ...start(true), belastungGeprueft: [v.key] }), undefined);
  });

  it("zählt bei längeren Serien auch frühe Rückgänge und empfiehlt nur einen Schritt", () => {
    const st = start();
    st.session.items[0].sets = 4;
    st.entries.p.push(offen());
    const daten = log();
    daten.forEach((s, i) => s.exercises[0].sets.splice(3, 0, satz(50, i ? 8 : 7, 1)));
    const v = rat(st, { log: daten })!;
    assert.match(v.begruendung!, /2–3 Sätze.*3 davon.*Satz 4/);
    const neu = setItemSets(st.session, v.ziel.id, v.ziel.sets - 1);
    assert.equal(neu.items[0].sets, 3);
  });

  it("erhält beim Übernehmen alle Aufwärmsätze und alle bereits absolvierten Arbeitssätze", () => {
    for (const live of [true, false]) {
      const st = start(live);
      const v = rat(st)!;
      const session = setItemSets(st.session, v.ziel.id, v.ziel.sets - 1);
      const neu = reconcileEntries(st.entries, st.session, session, {
        allLib: LIB, lastPerf: () => null, daysAgo: 4, scale: NEUTRAL_SCALE,
      });
      assert.deepEqual(neu.p, st.entries.p.slice(0, -1));
      assert.equal(neu.p.length, 4);
      assert.equal(st.entries.p.length, 5);
    }
  });

  it("verlangt ein aktuelles, reproduzierbares Muster und vergleicht dieselbe Einstellung", () => {
    for (const anders of [
      (s: LoggedSession) => { s.ortId = "anderer-ort"; },
      (s: LoggedSession) => { s.exercises[0].modell = "lf:ss-cpx"; },
      (s: LoggedSession) => { delete s.exercises[0].modell; },
      (s: LoggedSession) => { s.exercises[0].note = "Griff B"; },
      (s: LoggedSession) => { s.exercises[0].sets[3] = satz(55, 6, 0); },
      (s: LoggedSession) => { s.exercises[0].sets[3].pauseDavorSek = 40; },
      (s: LoggedSession) => { delete s.exercises[0].sets[3].rir; },
      (s: LoggedSession) => { s.exercises[0].sets[3].rir = 2; },
      (s: LoggedSession) => { s.date = tag(4).date; },
      (s: LoggedSession) => { s.date = tag(-1).date; },
      (s: LoggedSession) => { s.date = tag(91).date; },
      (s: LoggedSession) => { s.backTraffic = "yellow"; },
      (s: LoggedSession) => { s.isExam = true; },
      (s: LoggedSession) => { s.isBackReset = true; },
      (s: LoggedSession) => { s.isDeload = true; },
    ]) {
      const daten = log();
      anders(daten[0]);
      assert.equal(rat(start(), { log: daten }), undefined);
    }
    for (const daten of [[], log(8), [...log(), tag(2, 8)], [tag(29), tag(36), tag(40)]])
      assert.equal(rat(start(), { log: daten }), undefined);
  });

  it("erkennt einen ungewöhnlich frühen Abfall nur mit Erholungssignal und nach jeder Korrektur neu", () => {
    const st = start(true);
    const pruefen = () => rat(st, { log: log(8) });
    assert.match(pruefen()!.begruendung!, /3 Sätze.*Satz 2.*6 Wdh.*keine Reserve/);
    st.entries.p[3].rir = 1;
    assert.equal(pruefen(), undefined);
    st.readiness = { sleep: 3, energy: 2, back: 3, soreness: 1, score: 0.7 };
    assert.match(pruefen()!.begruendung!, /Muskelkater/);
    st.entries.p[3] = satz(50, 9, 1);
    assert.equal(pruefen(), undefined);
    st.entries.p[3] = satz(50, 6, 0);
    st.entries.p[4].weight = "47.5";
    assert.equal(pruefen(), undefined);
    st.entries.p[4] = satz(50, 9, 2);
    st.entries.p[2] = offen();
    assert.equal(pruefen(), undefined);
  });

  it("respektiert Zusatzwünsche, geschonte Muskeln, Zweierpaare, Pausen und bereits reduzierte Tage", () => {
    const st = start();
    for (const session of [
      { ...st.session, variant: "exam" as const }, { ...st.session, variant: "reset" as const },
      setItemSets(st.session, "p", 2),
    ]) assert.equal(rat({ ...st, session }), undefined);
    assert.equal(rat(st, { schonen: true }), undefined);
    assert.equal(rat(st, { ort: null }), undefined);
    assert.equal(rat(st, { ort: { ...ort, equip: [] } }), undefined);
    assert.equal(rat(st, { disabled: [id] }), undefined);
    assert.equal(rat(st, { geschont: ["chest"] }), undefined);
    assert.equal(rat({ ...st, vorZusatz: { p: 2 } }), undefined);
    assert.equal(rat({ ...st, backSafe: true }), undefined);
    assert.equal(rat({ ...st, readiness: { sleep: 2, energy: 1, back: 2, score: 0.35 } }), undefined);
    assert.equal(rat({ ...st, rest: { itemId: "x", setIdx: 1, endsAt: 123, total: 60 } }), undefined);
    st.session.supersatz = ["p", "x"];
    assert.equal(rat(st), undefined);
  });
});
