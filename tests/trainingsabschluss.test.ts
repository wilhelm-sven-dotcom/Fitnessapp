import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { ActiveSessionState } from "@/lib/active-session";
import { erholungNachTraining, restVorschlag, ursprung } from "@/lib/atlas/weitertrainieren";
import { LIB } from "@/lib/exercises";
import { stabiEintraege, stabiPlan, stabiText } from "@/lib/ruecken-stabi";
import { satz, warm } from "./helfer";

const datum = "2026-03-19T13:00:00Z";
const byId = new Map(LIB.map(e => [e.id, e]));
const aktiv = { schonung: false, geschont: [], inaktiv: [] };

function stand(): ActiveSessionState {
  return {
    session: {
      id: "test", date: datum.slice(0, 10), createdAt: datum, source: "manuell", schemaVersion: 1,
      name: "Test", focus: "", briefing: "",
      items: ["chest_press_machine", "pec_deck"].map((exerciseId, i) => ({
        id: i ? "b" : "a", exerciseId, sets: 3, repLow: 8, repHigh: 12, why: "", intro: "",
      })),
    },
    currentIndex: 0, backSafe: false, startedAt: datum, schemaVersion: 1,
    phase: "exercise", entries: { a: [warm(15), satz(50, 10, 2)] },
  };
}

describe("Freiwilliger Abschluss für den unteren Rücken", () => {
  it("verlangt eine positive Rückmeldung und abgeschlossene Arbeitssätze", () => {
    const st = stand();
    for (const ampel of [null, "red", "yellow"] as const)
      assert.deepEqual(stabiPlan(st, ampel, LIB, aktiv).ids, []);
    assert.deepEqual(stabiPlan(st, "green", LIB, aktiv).ids, ["deadbug", "birddog"]);
    st.entries.a = [warm(15)];
    assert.deepEqual(stabiPlan(st, "green", LIB, aktiv).ids, []);
  });
  it("beachtet Schonung, Knie, deaktivierte Übungen und die heutige Rumpfbelastung", () => {
    const st = stand();
    const plan = (opts: Partial<Parameters<typeof stabiPlan>[3]> = {}) =>
      stabiPlan(st, "green", LIB, { ...aktiv, ...opts }).ids;
    assert.deepEqual(plan({ schonung: true }), []);
    assert.deepEqual(plan({ geschont: ["core"] }), []);
    assert.deepEqual(plan({ geschont: ["back"] }), []);
    assert.deepEqual(plan({ verletzungen: ["knie"] }), ["deadbug"]);
    assert.deepEqual(plan({ inaktiv: ["deadbug"] }), ["birddog"]);
    st.backSafe = true;
    assert.deepEqual(plan(), []);
    st.backSafe = false;
    st.session.items[0].exerciseId = "deadbug";
    st.entries.a = [satz(0, 5, 2)];
    assert.deepEqual(plan(), ["birddog"]);
    st.entries.a.push(satz(0, 5, 2), satz(0, 5, 2));
    assert.deepEqual(plan(), []);
    st.entries.a = [satz(0, 5, 0)];
    assert.deepEqual(plan(), []);
  });
  it("übernimmt nach Neuladen je Übung nur einen gültigen Eintrag", () => {
    const ok = { id: "deadbug", proSeite: 3 };
    const alt = [null, ok, ok, {id: "birddog", proSeite: 7}, {id: "x", proSeite: 2}];
    assert.deepEqual(stabiEintraege(alt), [ok]);
    assert.equal(stabiText(alt), "Dead Bug · 3 je Seite");
    assert.deepEqual(stabiEintraege({}), []);
  });
});

describe("ATLAS nach Zusatzsätzen", () => {
  it("respektiert die Wahl, bereits bearbeitete Stationen und Supersätze", () => {
    const st = stand();
    const neu = stand().session;
    neu.items[0].sets++;
    st.vorZusatz = ursprung(st, neu);
    st.session = neu;
    const rat = restVorschlag(st, byId);
    assert.equal(rat?.ziel.id, "b");
    assert.equal(rat?.n, 7);
    assert.equal(rat?.fertig, 1);
    st.belastungGeprueft = [rat!.key];
    assert.equal(restVorschlag(st, byId), undefined);
    st.belastungGeprueft = [];
    st.session.supersatz = ["a", "b"];
    assert.equal(restVorschlag(st, byId), undefined);
    st.session.supersatz = undefined;
    st.entries.b = [satz(40, 9, 1)];
    assert.equal(restVorschlag(st, byId), undefined);
    assert.equal(ursprung(st, stand().session), undefined);
  });
  it("kürzt nie die neu gewählte Übung und berücksichtigt nur wirklich geleistete Sätze für die Erholung", () => {
    const st = stand();
    st.session.items.pop();
    const neu = stand().session;
    st.vorZusatz = ursprung(st, neu);
    st.session = neu;
    assert.deepEqual(st.vorZusatz, { b: 0 });
    assert.equal(restVorschlag(st, byId), undefined);
    const jetzt = new Date("2026-03-19T13:03:00Z");
    assert.deepEqual(erholungNachTraining(st, LIB, jetzt), []);
    st.entries.b = [satz(25, 10, 2), satz(25, 10, 2)];
    assert.ok(erholungNachTraining(st, LIB, jetzt).includes("Brust"));
    st.entries.b.pop();
    assert.deepEqual(erholungNachTraining(st, LIB, jetzt), []);
  });
});
