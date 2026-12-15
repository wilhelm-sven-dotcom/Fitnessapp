import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BEINE, muskelErholung, schontMuskeln } from "@/lib/erholung";
import { LIB, STUDIO_EQUIP } from "@/lib/exercises";
import { hasFuer } from "@/lib/orte";
import { generateFallbackSession } from "@/lib/session-fallback";
import { supersatzVorschlag } from "@/lib/supersaetze";
import { schoneMuskeln } from "@/lib/tagesplan";
import { requestAtlasSession } from "@/lib/today-session";
import { reviewMission } from "@/lib/trainer";
import { muscleOf } from "@/lib/volume";
import { weekStartMon } from "@/lib/zeit";
import { einheit, ex, satz, uebung } from "./helfer";

const opts = {
  allLib: LIB,
  equip: STUDIO_EQUIP,
  budgetMin: 45,
  has: hasFuer({
    equip: STUDIO_EQUIP,
    nurGeraete: true,
    nurLifeFitness: true,
    studioHanteln: true,
  }),
};

function termin(date: Date) {
  return einheit(0, [uebung("curl_machine", [satz(20, 10), satz(20, 10)])], {
    date: date.toISOString(),
  });
}

function regelmaessig(tage: number) {
  return [4, 3, 2, 1].flatMap((w) =>
    Array.from({ length: tage }, (_, i) => {
      const d = weekStartMon();
      d.setDate(d.getDate() - 7 * w + i);
      return termin(d);
    }),
  );
}

describe("Trainingsrhythmus, Erholung und Tagesplan", () => {
  it("plant bei ein oder zwei Krafttagen auch in der kurzen Einheit Beine, Druck und Zug ein", () => {
    for (const ziel of [1, 2]) {
      const plan = generateFallbackSession({ ...opts, budgetMin: 30, log: regelmaessig(ziel) });
      assert.equal(plan.wochenziel, ziel);
      const muster = plan.items.map((it) => ex(it.exerciseId).pattern);
      assert.ok(muster.some((p) => ["squat", "lunge", "hinge"].includes(p)));
      assert.ok(muster.some((p) => ["hpush", "vpush"].includes(p)));
      assert.ok(muster.some((p) => ["hpull", "vpull"].includes(p)));
      assert.match(plan.name, /Ganzkörper/);
    }
  });

  it("wechselt bei vier Krafttagen trotz zwei Einträgen am ersten Tag nur einmal", () => {
    const log = regelmaessig(4);
    const oben = generateFallbackSession({ ...opts, log });
    assert.match(oben.name, /Oberkörper/);
    assert.ok(oben.items.every((it) => schontMuskeln(ex(it.exerciseId), BEINE)));
    log.push(termin(new Date()), termin(new Date()));
    const unten = generateFallbackSession({ ...opts, log });
    assert.match(unten.name, /Unterkörper/);
    assert.ok(
      unten.items.every((it) => [...BEINE, "core"].includes(muscleOf(ex(it.exerciseId)).primary)),
    );
    const rueckblick = reviewMission(
      { kw: 7, weekKey: "2026-02-09", sessionsTarget: 2, setsTarget: 4 },
      [termin(new Date(2026, 1, 11, 8)), termin(new Date(2026, 1, 11, 17))],
      LIB,
    );
    assert.equal(rueckblick.sessions, 1);
    assert.equal(rueckblick.sets, 4);
  });

  it("hält die Beine auch bei Fokuswunsch, Zeitüberschuss und hartem Lauf aus dem Plan", () => {
    const log = regelmaessig(2);
    const erholung = muskelErholung(log, LIB, [
      {
        id: "lauf",
        source: "manual",
        sport: "run",
        intensity: "hard",
        date: new Date().toISOString(),
        durationSec: 1800,
      },
    ]);
    for (const budgetMin of [30, 90]) {
      const plan = generateFallbackSession({
        ...opts,
        log,
        budgetMin,
        fokusMuskeln: ["quads"],
        geschont: erholung.schonen,
      });
      assert.ok(plan.items.length >= 2);
      assert.ok(plan.items.every((it) => schontMuskeln(ex(it.exerciseId), BEINE)));
      assert.match(plan.name, /Oberkörper/);
      if (budgetMin === 30) assert.ok(supersatzVorschlag(plan, LIB, budgetMin));
    }
  });

  it("erhält manuelle Anpassungen und trennt das Paar, wenn ein Partner geschont wird", () => {
    const original = generateFallbackSession({ ...opts, log: [], budgetMin: 30 });
    const plan = { ...original, edited: true, supersatz: supersatzVorschlag(original, LIB, 30) };
    assert.ok(plan.supersatz);
    const zuvor = structuredClone(plan);
    const ohneBrust = schoneMuskeln(plan, LIB, ["chest"]);
    assert.ok(ohneBrust.items.length < plan.items.length);
    assert.equal(ohneBrust.supersatz, undefined);
    assert.deepEqual(schoneMuskeln(plan, LIB, []), zuvor);
    const erledigt = { ...plan, completedAt: new Date().toISOString() };
    assert.equal(schoneMuskeln(erledigt, LIB, ["chest"]), erledigt);
  });

  it("teilt ATLAS das persönliche Ziel mit und verwirft Antworten mit geschonten Übungen", async () => {
    let payload: { availableIds: string[]; context: string } | undefined;
    const original = globalThis.fetch;
    try {
      globalThis.fetch = async (_, init) => {
        payload = JSON.parse(String(init?.body));
        return Response.json({ ok: true, session: { items: [{ exerciseId: "leg_press" }] } });
      };
      const r = await requestAtlasSession({
        ...opts,
        log: regelmaessig(2),
        body: [],
        cardio: [],
        geschont: [...BEINE],
      });
      assert.ok(payload);
      assert.match(payload.context, /0 von 2 Krafttagen/);
      assert.match(payload.context, /Heute schonen/);
      assert.ok(payload.availableIds.every((id) => schontMuskeln(ex(id), BEINE)));
      assert.deepEqual(r, { fehler: "unbrauchbar" });
    } finally {
      globalThis.fetch = original;
    }
  });
});
