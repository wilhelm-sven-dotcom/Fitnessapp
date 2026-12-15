import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { planZumStart, reconcileEntries } from "@/lib/active-session";
import { sanitizeDailySession } from "@/lib/atlas/session-tool";
import { LIB, STUDIO_EQUIP } from "@/lib/exercises";
import { reqOk } from "@/lib/progression";
import { NEUTRAL_SCALE } from "@/lib/readiness";
import { generateFallbackSession, muskelBedarf } from "@/lib/session-fallback";
import { addItem, resolveDailySession, swapItem, type DailySession } from "@/lib/session-model";
import { estimateSessionMin } from "@/lib/session-time";
import { addPoolFor, swapPoolFor } from "@/lib/swap-pool";
import { requestAtlasSession } from "@/lib/today-session";
import { bewegungKey, eineJeBewegung, eindeutigerPlan } from "@/lib/varianten";
import { muscleOf } from "@/lib/volume";
import { einheit, ex, hasStudio, satz, uebung, warm } from "./helfer";

const opts = {
  allLib: LIB,
  has: hasStudio,
  log: [],
  budgetMin: 45,
  ort: "Studio",
  equip: STUDIO_EQUIP,
};
const studio = LIB.filter((e) => reqOk(e, hasStudio));
const ids = (s: DailySession) => s.items.map((it) => it.exerciseId);
const plan = generateFallbackSession(opts);

describe("Bewegungen im Studio", () => {
  it("liest das Protokoll nur bei mehreren Varianten und höchstens einmal je Auswahl", () => {
    let gelesen = 0;
    const auswahl = { get log() { gelesen++; return []; } };
    const liste = [ex("leg_press"), ex("hip_abduction")];
    assert.deepEqual(eineJeBewegung([], auswahl), []);
    assert.deepEqual(eineJeBewegung(liste, auswahl), liste);
    assert.equal(gelesen, 0);
    assert.deepEqual(eineJeBewegung([...liste, ex("linear_leg_press"), ex("leg_curl"), ex("seated_leg_curl")], auswahl),
      [...liste, ex("leg_curl")]);
    assert.equal(gelesen, 1);
  });

  it("zeigt 24 Kraftbewegungen und 4 Zeitblöcke, ohne Übungen am Kombigerät zu verlieren", () => {
    const liste = eineJeBewegung(studio, opts);
    assert.equal(studio.length, 40);
    assert.equal(liste.filter((e) => e.pattern !== "cardio").length, 24);
    assert.equal(liste.filter((e) => e.pattern === "cardio").length, 4);
    for (const [a, b] of [
      ["leg_press", "linear_leg_press"],
      ["leg_curl", "seated_leg_curl"],
      ["chest_press_machine", "dual_axis_press"],
      ["cable_fly", "pec_deck"],
      ["curl_machine", "cable_curl"],
      ["lateral_machine", "cable_lateral"],
      ["pushdown", "tri_cable_oh"],
      ["lat_pulldown", "assisted_chin"],
      ["crunch_machine", "decline_crunch"],
      ["cable_chop", "torso_rotation"],
      ["seated_back_extension", "back_ext"],
      ["assisted_dip", "seated_dip"],
    ])
      assert.equal(bewegungKey(a), bewegungKey(b));
    for (const [a, b] of [
      ["hip_adduction", "hip_abduction"],
      ["assisted_chin", "assisted_dip"],
      ["leg_press", "leg_extension"],
      ["pec_deck", "reverse_fly_machine"],
    ])
      assert.notEqual(bewegungKey(a), bewegungKey(b));
  });

  it("vermeidet Doppelungen auch beim Verlängern und bei Schonung", () => {
    for (const budgetMin of [20, 30, 45, 60, 90, 120, 180]) {
      for (const backSafe of [false, true]) {
        const s = generateFallbackSession({ ...opts, budgetMin, backSafe, injuries: ["rücken"] });
        assert.equal(eindeutigerPlan(s), s);
        assert.equal(
          estimateSessionMin(resolveDailySession(s, LIB, hasStudio)) <= budgetMin + 2,
          true,
        );
        assert.ok(s.items.length >= 3);
      }
    }
  });

  it("bevorzugt die zuletzt benutzte Station am Ort und respektiert Alternativen und Suche", () => {
    const beide = [ex("leg_press"), ex("linear_leg_press")];
    const log = [
      einheit(8, [uebung("linear_leg_press", [satz(100, 10)])], { ort: "Studio" }),
      einheit(4, [uebung("leg_press", [satz(50, 10)])], { ort: "Anderswo" }),
      einheit(3, [uebung("leg_press", [satz(60, 12)])], { ort: "Studio", isDeload: true }),
      einheit(1, [uebung("leg_press", [warm(20)])], { ort: "Studio" }),
    ];
    assert.equal(eineJeBewegung(beide, { ...opts, log })[0].id, "linear_leg_press");
    assert.equal(
      eineJeBewegung(beide, { ...opts, log, disabled: ["linear_leg_press"] })[0].id,
      "leg_press",
    );
    assert.equal(
      eineJeBewegung(beide, { ...opts, wish: "Bitte Gerät 047" })[0].id,
      "linear_leg_press",
    );
    assert.equal(eineJeBewegung([beide[1]], opts)[0].id, "linear_leg_press");
    assert.ok(
      ids(generateFallbackSession({ ...opts, disabled: ["leg_press"] })).includes(
        "linear_leg_press",
      ),
    );
  });

  it("bietet einen Wechsel an und blockiert die zweite Presse auf einem anderen Platz", () => {
    const linear = ex("linear_leg_press");
    const slot = plan.items.find((it) => it.exerciseId === "leg_press")!;
    const anderer = plan.items.find((it) => it !== slot)!;
    assert.ok(slot);
    assert.equal(swapPoolFor(plan, slot.id, LIB, hasStudio, [])[1].id, linear.id);
    assert.ok(!swapPoolFor(plan, anderer.id, LIB, hasStudio, []).some((e) => e.id === linear.id));
    assert.ok(!addPoolFor(plan, LIB, hasStudio, []).some((e) => e.id === linear.id));
    assert.equal(addItem(plan, linear), plan);
    assert.equal(swapItem(plan, anderer.id, linear), plan);
    const getauscht = swapItem(plan, slot.id, linear);
    assert.ok(ids(getauscht).includes(linear.id));
    assert.ok(!ids(getauscht).includes("leg_press"));
    const werte = reconcileEntries({ [slot.id]: [satz(80, 10)] }, plan, getauscht, {
      allLib: LIB,
      lastPerf: () => null,
      daysAgo: null,
      scale: NEUTRAL_SCALE,
    });
    assert.ok(werte[slot.id].every((s) => !s.weight && !s.reps));
  });

  it("bereinigt alte Pläne ohne Veränderung des gespeicherten Originals", () => {
    const alt = {
      ...plan,
      edited: true,
      items: [...plan.items, { ...plan.items[0], id: "i99", exerciseId: "linear_leg_press" }],
    };
    const neu = planZumStart(alt, LIB, hasStudio, NEUTRAL_SCALE, 45, false);
    assert.deepEqual(neu.items, plan.items);
    assert.equal(alt.items.length, plan.items.length + 1);
  });

  it("filtert Varianten schon vor der KI-Anfrage und prüft auch die Antwort", async () => {
    const alle = [
      "leg_press",
      "linear_leg_press",
      "leg_curl",
      "seated_leg_curl",
      "chest_press_machine",
    ];
    const bereinigt = sanitizeDailySession(
      { items: alle.map((exerciseId) => ({ exerciseId })) },
      alle,
    );
    assert.deepEqual(
      bereinigt?.items.map((it) => it.exerciseId),
      ["leg_press", "leg_curl", "chest_press_machine"],
    );
    const fetchAlt = globalThis.fetch;
    let payload: { availableIds: string[]; context: string } | undefined;
    try {
      globalThis.fetch = async (_, init) => {
        payload = JSON.parse(String(init?.body));
        return Response.json({ ok: true, session: { items: [plan.items[0], plan.items[0]] } });
      };
      const r = await requestAtlasSession({
        ...opts,
        ort: { name: "Studio", geraete: [] },
        body: [],
        cardio: [],
        fokusMuskeln: ["biceps"],
      });
      assert.equal(payload?.availableIds.length, 24);
      assert.match(payload?.context ?? "", /Bizeps/);
      assert.deepEqual(r, { fehler: "unbrauchbar" });
    } finally {
      globalThis.fetch = fetchAlt;
    }
  });
});

describe("Muskelbedarf und persönlicher Fokus", () => {
  it("behält beide gewünschten Muskelgruppen auch bei wenig Zeit und gleichem Bewegungsmuster", () => {
    for (const budgetMin of [20, 45, 90]) {
      const s = generateFallbackSession({
        ...opts,
        fokusMuskeln: ["biceps", "triceps"],
        budgetMin,
      });
      const muskeln = s.items
        .filter((it) => it.why.includes("Dein Fokus"))
        .map((it) => muscleOf(ex(it.exerciseId)).primary);
      assert.ok(muskeln.includes("biceps") && muskeln.includes("triceps"));
      assert.match(s.focus, /Bizeps/);
      assert.match(s.focus, /Trizeps/);
    }
  });
  it("nutzt bei der Beinrückseite gezielt Beinbeuger, auch wenn Adduktion zuerst im Pool ist", () => {
    const s = generateFallbackSession({
      ...opts,
      allLib: [ex("hip_adduction"), ex("leg_curl")],
      fokusMuskeln: ["hamstrings"],
    });
    assert.equal(s.items[0].exerciseId, "leg_curl");
    assert.match(s.items[0].why, /Dein Fokus auf Beinrückseite/);
  });
  it("gibt nach einem direkten Reiz an einem anderen Ort 48 Stunden keine Extra-Priorität", () => {
    const log = [einheit(1, [uebung("cable_curl", [satz(15, 10)])], { ort: "Nord" })];
    assert.equal(muskelBedarf(log, LIB, ["biceps"]).get("biceps")?.fokus, false);
    const s = generateFallbackSession({ ...opts, log, budgetMin: 120, fokusMuskeln: ["biceps"] });
    assert.ok(!ids(s).includes("curl_machine"));
    assert.equal(
      muskelBedarf([einheit(1, [uebung("cable_curl", [warm(10)])])], LIB, ["biceps"]).get("biceps")
        ?.fokus,
      true,
    );
  });
  it("gibt der Schonung Vorrang und lässt gesperrte Alternativen aus", () => {
    const s = generateFallbackSession({
      ...opts,
      budgetMin: 120,
      fokusMuskeln: ["biceps", "quads"],
      injuries: ["knie"],
      disabled: ["curl_machine", "cable_curl"],
    });
    assert.ok(!ids(s).some((id) => ["biceps", "quads"].includes(muscleOf(ex(id)).primary)));
    assert.doesNotMatch(s.focus, /Bizeps|Quadrizeps/);
  });
});
