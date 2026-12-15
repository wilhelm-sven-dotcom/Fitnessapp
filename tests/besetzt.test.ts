import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  doneWorkSets,
  firstOpenWorkSet,
  ladeTrainingsstand,
  nextOpenItemIndex,
  nextSetPreview,
  persistActiveState,
  type ActiveSessionState,
} from "@/lib/active-session";
import { besetzt } from "@/lib/besetzt";
import { LIB, STUDIO_EQUIP } from "@/lib/exercises";
import { NEUTRAL_SCALE } from "@/lib/readiness";
import { satz, warm } from "./helfer";
import { frischerSpeicher } from "./speicher-attrappe";

const katalog = new Map(LIB.map((e) => [e.id, e]));
const leer = () => ({ weight: "42.5", reps: "" });
const start = (...ids: string[]): ActiveSessionState => {
  const jetzt = new Date().toISOString();
  const items = ids.map((exerciseId, i) => ({
    exerciseId,
    id: "p" + i,
    sets: 2,
    repLow: 8,
    repHigh: 12,
    why: "",
    intro: "",
  }));
  return {
    session: {
      id: "test",
      date: jetzt.slice(0, 10),
      createdAt: jetzt,
      source: "manuell",
      schemaVersion: 1,
      name: "Runde",
      focus: "",
      briefing: "",
      items,
    },
    currentIndex: 0,
    backSafe: false,
    startedAt: jetzt,
    schemaVersion: 1,
    phase: "exercise",
    entries: Object.fromEntries(items.map((it) => [it.id, [leer(), leer()]])),
  };
};
const vorschlag = (st: ActiveSessionState, id = st.session.items[st.currentIndex].id) =>
  besetzt(st, id, katalog, STUDIO_EQUIP);
const reihe = (st: ActiveSessionState) => st.session.items.map((t) => t.id);

describe("Station besetzt", () => {
  it("zieht eine vorhandene Kraftübung anderer Muskeln vor und führt zum ersten offenen Satz zurück", () => {
    const st = start("chest_press_machine", "pec_deck", "block_bike", "leg_press");
    st.entries.p0 = [warm(25), satz(45, 10, 2), leer()];
    st.pauseGemessen = { itemId: "p0", setIdx: 1, bis: Date.now(), sek: 105 };
    const v = vorschlag(st)!;
    assert.equal(v.jetzt[0].id, "leg_press");
    assert.equal(v.aufwaermen, true);
    assert.deepEqual(reihe(v.stand), ["p3", "p0", "p1", "p2"]);
    assert.deepEqual(reihe(st), ["p0", "p1", "p2", "p3"]);
    assert.equal(v.stand.entries, st.entries);
    assert.equal(doneWorkSets(v.stand.entries), 1);
    assert.equal(v.stand.pauseGemessen, undefined);
    assert.deepEqual(v.stand.zurueckgestellt, ["p0"]);
    const nach = { ...v.stand, entries: { ...st.entries, p3: [satz(70, 9), satz(70, 8)] } };
    assert.equal(nextOpenItemIndex(nach, nach.currentIndex, katalog), 1);
    const ziel = nextSetPreview(nach, "p3", katalog, {
      scale: NEUTRAL_SCALE,
      lastPerf: () => null,
    });
    assert.ok(ziel.kind === "satz");
    assert.equal(ziel.exName, katalog.get("chest_press_machine")!.name);
    assert.equal(ziel.setNo, 2);
    assert.equal(ziel.weight, "42.5");
  });

  it("überspringt Übungen an derselben Kombistation und gerade geschonte Bereiche", () => {
    const st = start("hip_abduction", "hip_adduction", "leg_extension", "curl_machine");
    const v = besetzt(st, "p0", katalog, STUDIO_EQUIP, ["quads"]);
    assert.deepEqual(
      v?.jetzt.map((e) => e.id),
      ["curl_machine"],
    );
    assert.equal(vorschlag(start("hip_adduction", "hip_abduction")), null);
    assert.equal(vorschlag(start("pec_deck", "reverse_fly_machine")), null);
    assert.equal(vorschlag(start("cable_curl", "cable_row"))?.jetzt[0].id, "cable_row");
  });

  it("schiebt bei zwei belegten Geräten eine dritte Station vor und kennzeichnet erneute Versuche", () => {
    const a = vorschlag(start("chest_press_machine", "leg_press", "curl_machine"))!.stand;
    const b = vorschlag(a)!;
    assert.equal(b.jetzt[0].id, "curl_machine");
    assert.equal(b.erneut, false);
    assert.deepEqual(b.stand.zurueckgestellt, ["p1", "p0"]);
    const c = vorschlag(b.stand)!;
    assert.equal(c.erneut, true);
    assert.equal(new Set(reihe(c.stand)).size, 3);
  });

  it("berührt während einer Pause, Prüfung oder ohne offene Alternative nichts", () => {
    const st = start("leg_press", "chest_press_machine");
    assert.equal(
      vorschlag({ ...st, rest: { itemId: "p0", setIdx: 0, endsAt: Date.now(), total: 90 } }),
      null,
    );
    assert.equal(vorschlag({ ...st, phase: "finish" }), null);
    assert.equal(vorschlag({ ...st, session: { ...st.session, variant: "exam" } }), null);
    assert.equal(vorschlag(st, "p1"), null);
    assert.equal(vorschlag(start("floorpress", "chest_press_machine")), null);
    st.entries.p1 = [satz(45, 8), satz(45, 9)];
    assert.equal(vorschlag(st), null);
    assert.equal(vorschlag({ ...st, currentIndex: 1 }), null);
  });

  it("behält die Reihenfolge und Teilprotokolle auch beim Neuladen", async () => {
    frischerSpeicher();
    const st = start("chest_press_machine", "leg_press");
    st.currentIndex = 1;
    st.entries.p1 = [satz(55, 8, 2), leer()];
    const neu = vorschlag(st)!.stand;
    assert.ok(await persistActiveState(neu));
    const { laufend } = await ladeTrainingsstand();
    assert.ok(laufend);
    assert.deepEqual(laufend.zurueckgestellt, ["p1"]);
    assert.deepEqual(reihe(laufend), ["p0", "p1"]);
    assert.equal(laufend.currentIndex, 0);
    assert.deepEqual(laufend.entries, st.entries);
    assert.equal(firstOpenWorkSet(laufend.entries.p1), 1);
  });

  it("trennt nur das betroffene Paar und lässt die Sätze beider Seiten unberührt", () => {
    const st = start("chest_press_machine", "cable_row");
    st.session.supersatz = ["p0", "p1"];
    const vorbereitung = vorschlag(st, "p1")!;
    assert.equal(vorbereitung.getrennt, true);
    assert.equal(vorbereitung.stand.session.supersatz, undefined);
    assert.deepEqual(vorbereitung.stand.zurueckgestellt, ["p1"]);
    assert.equal(vorbereitung.stand.currentIndex, 0);
    st.supersatzBereit = true;
    st.entries.p0 = [satz(35, 10, 2), leer()];
    st.entries.p1 = [satz(40, 9, 1), leer()];
    const laufend = vorschlag(st)!;
    assert.deepEqual(reihe(laufend.stand), ["p1", "p0"]);
    assert.equal(laufend.stand.supersatzBereit, undefined);
    assert.equal(laufend.stand.session.supersatz, undefined);
    assert.equal(laufend.stand.entries, st.entries);
    assert.equal(doneWorkSets(laufend.stand.entries), 2);
    assert.equal(nextOpenItemIndex(laufend.stand, 0, katalog), 1);
  });

  it("beginnt nach dem Auflösen des Supersatzes möglichst mit der freien Seite", () => {
    const st = start("chest_press_machine", "cable_row", "leg_press");
    st.session.supersatz = ["p0", "p1"];
    const frei = vorschlag(st, "p1")!;
    assert.equal(frei.jetzt[0].id, "chest_press_machine");
    assert.deepEqual(reihe(frei.stand), ["p0", "p1", "p2"]);
  });

  it("verschiebt einen anderen Supersatz als Einheit", () => {
    const st = start("leg_press", "chest_press_machine", "cable_row");
    st.session.supersatz = ["p1", "p2"];
    const v = vorschlag(st)!;
    assert.deepEqual(
      v.jetzt.map((e) => e.id),
      ["chest_press_machine", "cable_row"],
    );
    assert.deepEqual(v.stand.session.supersatz, ["p1", "p2"]);
    assert.deepEqual(reihe(v.stand), ["p1", "p2", "p0"]);
    assert.equal(v.getrennt, false);
  });
});
