import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { korrigiereSatz, type ActiveSessionState } from "@/lib/active-session";
import { eigenerAbfall, leichtererStart, vorermuedung } from "@/lib/atlas/vorermuedung";
import { LIB } from "@/lib/exercises";
import type { SetEntry } from "@/lib/types";
import { ex, satz, warm } from "./helfer";

const katalog = new Map(LIB.map(e => [e.id, e]));
const datum = "2026-03-19T13:00:00Z";
const offen = { weight: "30", reps: "" };
const abfall = () => [warm(15), satz(50, 12, 2), satz(50, 10, 1), satz(50, 8, 0)];
const item = (id: string, exerciseId: string) => {
  const { sets, repLow, repHigh } = ex(exerciseId);
  return { id, exerciseId, sets, repLow, repHigh, why: "", intro: "" };
};
const start = (quelle = "chest_press_machine", ziel = "pec_deck"): ActiveSessionState => ({
  session: {
    id: "heute", date: datum.slice(0, 10), createdAt: datum, source: "atlas", schemaVersion: 1,
    name: "Kraft", focus: "", briefing: "", items: [item("a", quelle), item("b", ziel)],
  },
  currentIndex: 1, backSafe: false, startedAt: datum, schemaVersion: 1, phase: "exercise",
  entries: { a: abfall(), b: [warm(10), offen, offen, offen] },
});
const rat = (st: ActiveSessionState) => vorermuedung(st, "b", katalog);
const direkt = (st: ActiveSessionState) => eigenerAbfall(st, "a", katalog);

describe("ATLAS erkennt Vorermüdung über mehrere Übungen", () => {
  it("erklärt den Einbruch direkt und beim nächsten Gerät, ohne Lasten zu übertragen", () => {
    const st = start();
    const vorher = structuredClone(st);
    assert.match(direkt(st)!, /Brust · 12 auf 8 Wdh/);
    const v = rat(st)!;
    assert.equal(v.muskel, "chest");
    assert.equal(v.name, "Brust");
    assert.equal(v.saetze, 3);
    assert.equal(v.deutlich, true);
    assert.match(v.text, /Brustpresse.*12.*8.*Weniger Wiederholungen/);
    assert.match(v.grund, /50 kg.*12.*8/);
    assert.deepEqual(st, vorher);
    st.entries.b[1] = satz(30, 8, 1);
    assert.match(rat(st)!.text, /Weniger Wiederholungen können hier normal sein/);
    st.entries.b[1] = satz(30, 15, 3);
    assert.equal(rat(st), undefined);
  });

  it("bezieht Bizeps und Trizeps vorsichtig ein, ohne bei einer Nebenrolle die Last zu ändern", () => {
    for (const [von, auf, muskel] of [
      ["row_machine", "curl", "biceps"],
      ["lat_pulldown", "hammer_curl", "biceps"],
      ["chest_press_machine", "pushdown", "triceps"],
      ["pushdown", "chest_press_machine", "triceps"],
    ]) {
      const v = rat(start(von, auf))!;
      assert.equal(v.muskel, muskel);
      assert.equal(v.deutlich, false);
      assert.match(v.grund, /unterstützend/);
    }
    assert.equal(rat(start("leg_press", "curl")), undefined);
    assert.equal(rat(start("row_machine", "seated_back_extension")), undefined);
    assert.equal(rat(start("chest_press_machine", "chest_press_machine")), undefined);
  });

  it("erkennt eine klare Serie auch ohne Reserveangabe, keinen einzelnen niedrigeren Wert", () => {
    const st = start();
    st.entries.a = [satz(50, 12), satz(50, 8)];
    assert.equal(direkt(st), undefined);
    assert.equal(rat(st), undefined);
    st.entries.a = [satz(50, 12), satz(50, 10), satz(50, 8)];
    assert.match(direkt(st)!, /12 auf 8/);
    assert.equal(rat(st)?.deutlich, true);
    st.entries.a = [satz(50, 12), satz(50, 11), satz(50, 10)];
    assert.equal(rat(st), undefined);
    st.entries.a = [satz(50, 10, 0), satz(50, 8, 1)];
    assert.equal(rat(st), undefined, "mit Reserve nur eine Wdh. Differenz");
  });

  it("verwirft nach Berichtigung, Löschen oder Rücknahme nicht mehr gültige Aussagen", () => {
    const st = start();
    st.entries.a = [warm(20), satz(50, 12, 2), satz(50, 8, 1), offen];
    assert.equal(rat(st)?.deutlich, true);
    for (const neu of [satz(50, 11, 1), satz(50, 8, 3), satz(52.5, 8, 1), null]) {
      const berichtigt = korrigiereSatz(st, "a", 2, neu);
      assert.equal(direkt(berichtigt), undefined);
      assert.equal(rat(berichtigt), undefined);
    }
    assert.equal(rat(st)?.deutlich, true);
    assert.equal(rat(korrigiereSatz(start(), "a", 2, null)), undefined, "keine Lücken überbrücken");
  });

  it("ignoriert zu kurze Pausen, Lastwechsel, unplausible Werte und bloße Planvorgaben", () => {
    const st = start();
    for (const sets of [
      [warm(15), warm(30), offen, offen],
      [satz(50, 12, 2), { ...satz(50, 8, 0), pauseDavorSek: 35 }],
      [satz(50, 12, 2), { ...satz(50, 9, 2), pauseDavorSek: 150 }, { ...satz(50, 6, 1), pauseDavorSek: 65 }],
      [satz(50, 12, 2), satz(55, 9, 1), satz(60, 6, 0)],
      [satz("", 12, 2), satz("", 6, 0)],
      [satz(50, 12, 2), satz(50, 0, 0)],
      [satz(50, 12, 2), satz(50, 6, -1)],
      [satz(50, 48, 2), satz(50, 6, 1)],
    ]) {
      st.entries.a = sets;
      assert.equal(direkt(st), undefined);
      assert.equal(rat(st), undefined);
    }
  });

  it("verwendet erfasste Sätze statt Planposition und deutet spätere Sätze nicht rückwirkend", () => {
    const st = start();
    st.session.items.reverse();
    st.currentIndex = 0;
    assert.equal(rat(st)?.deutlich, true, "auch ohne ältere Zeitstempel");
    const um = (s: SetEntry, sek: number) => ({ ...s, erfasstAm: Date.parse(datum) + sek * 1000 });
    st.entries.a = [um(satz(50, 8, 1), 240), um(satz(50, 12, 2), 120)];
    assert.equal(rat(st)?.deutlich, true);
    st.entries.b = [um(satz(30, 7, 1), 180), offen];
    assert.equal(rat(st), undefined);
    st.entries.b = [um(satz(30, 7, 1), 300), offen];
    assert.equal(rat(st)?.deutlich, true);
    st.entries.b.push(um(satz(30, 6, 0), 400));
    assert.equal(rat(st), undefined);
  });

  it("bündelt mehrere belastende Übungen, aber keine offenen Sätze oder reinen Aufwärmsätze", () => {
    const st = start();
    st.session.items.push(item("c", "bench_db"));
    const reihe = [warm(10), satz(50, 10, 1), satz(50, 10, 1), satz(50, 10, 1)];
    st.entries.a = reihe;
    st.entries.c = [warm(10), offen, offen, offen];
    assert.equal(rat(st), undefined);
    st.entries.c = reihe.map(s => ({ ...s, weight: "20" }));
    assert.equal(rat(st)?.deutlich, true);
    assert.equal(rat(st)?.saetze, 6);
    assert.doesNotMatch(rat(st)!.text, /→/);
    for (const s of [...st.entries.a, ...st.entries.c]) delete s.rir;
    assert.equal(rat(st)?.deutlich, false);
  });

  it("lässt Krafttest, Ausdauer, Rückensignal, Supersatz und Gegengewicht unberührt", () => {
    for (const variant of ["exam", "reset"] as const) {
      const st = start();
      st.session.variant = variant;
      assert.equal(direkt(st), undefined);
      assert.equal(rat(st), undefined);
    }
    const st = start();
    assert.equal(rat({ ...st, backTraffic: "red" }), undefined);
    assert.equal(rat({ ...st, phase: "finish" }), undefined);
    assert.equal(rat(start("assisted_chin", "row_machine")), undefined);
    assert.equal(rat(start("block_bike", "plank")), undefined);
    st.session.supersatz = ["a", "b"];
    assert.equal(direkt(st), undefined);
    assert.equal(rat(st), undefined);
  });
});

it("bietet höchstens eine Stufe an und lässt Aufwärmsätze und individuelle Gewichte unverändert", () => {
  const st = start();
  const ziel = ex("pec_deck");
  const rat = leichtererStart(st, ziel, 2.5)!;
  assert.equal(rat.kg, 27.5);
  assert.deepEqual(rat.stand.entries.b.map(s => s.weight), ["10", "27.5", "27.5", "27.5"]);
  assert.equal(leichtererStart(rat.stand, ziel, 2.5), undefined);
  assert.deepEqual(st.entries.b.map(s => s.weight), ["10", "30", "30", "30"]);
  st.entries.b[2] = { weight: "35", reps: "" };
  assert.equal(leichtererStart(st, ziel, 2.5), undefined);
  st.entries.b[2] = satz(30, 8);
  assert.equal(leichtererStart(st, ziel, 2.5), undefined);
});
