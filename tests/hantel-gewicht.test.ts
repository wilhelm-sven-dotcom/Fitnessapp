import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  itemExercise, nextSetPreview, prefillEntries, prefillFor, prescForItem,
  reconcileEntries, stufeFuerUebung, type PrefillOpts,
} from "@/lib/active-session";
import { LIB } from "@/lib/exercises";
import { dumbbellHint, kurzhantelAnzahl } from "@/lib/equipment";
import { liveCoachGewicht } from "@/lib/progression";
import { NEUTRAL_SCALE } from "@/lib/readiness";
import { swapItem, type DailySession } from "@/lib/session-model";
import { liveLine } from "@/lib/trainer";
import { ex, satz } from "./helfer";

it("verdoppelt einarmiges Rudern nicht und zeigt Viertelkilo exakt an", () => {
  assert.equal(dumbbellHint(16.25, kurzhantelAnzahl(ex("row1"))), "Eine Kurzhantel mit 16,25 kg");
  assert.equal(dumbbellHint(16.25, kurzhantelAnzahl(ex("bench_db"))), "2 × 16,25 kg · 32,5 kg gesamt");
  assert.equal(kurzhantelAnzahl(ex("preacher_curl")), 1);
  assert.equal(kurzhantelAnzahl(ex("bench_bar")), undefined);
});

const plan: DailySession = {
  id: "gemischt", date: "2026-04-04", name: "Studio", focus: "", briefing: "",
  items: ["leg_press", "bench_db"].map((exerciseId, i) => ({
    id: `i${i + 1}`, exerciseId, sets: 2, repLow: 8, repHigh: 10, why: "", intro: "",
  })),
  source: "manuell", createdAt: "2026-04-04T10:00:00Z", schemaVersion: 1,
};
const opts: PrefillOpts = {
  allLib: LIB, weightStep: 2.5, hantelStep: 1.25, daysAgo: 3, scale: NEUTRAL_SCALE,
  lastPerf: (id) => {
    const kg = id === "leg_press" ? 100 : id === "goblet" ? 21.25 : 20;
    return { date: "2026-04-01", sets: [satz(kg, 10), satz(kg, 10)] };
  },
};

describe("Unterschiedliche Gewichtsstufen für Maschinen und Hanteln", () => {
  it("verwendet für Vorschau, Aufwärmsätze und Arbeitssätze die Stufe der jeweiligen Übung", () => {
    const entries = prefillEntries(plan, opts);
    assert.deepEqual(entries.i1.map((s) => s.weight), ["40", "67.5", "102.5", "102.5"]);
    assert.deepEqual(entries.i2.map((s) => s.weight), ["8.75", "13.75", "21.25", "21.25"]);
    for (const it of plan.items) {
      const basis = ex(it.exerciseId);
      const vorschlag = prescForItem(itemExercise(basis, it), opts);
      assert.equal(prefillFor(it, basis, opts, false)[0].weight, vorschlag.w);
      assert.equal(entries[it.id].find((s) => !s.warmup)?.weight, vorschlag.w);
    }
  });

  it("zeigt nach der Beinpresse die nächste Hantelstufe und respektiert manuelle Einträge", () => {
    const entries = prefillEntries(plan, opts);
    entries.i1 = [satz(102.5, 10), satz(102.5, 10)];
    const byId = new Map(LIB.map((e) => [e.id, e]));
    const naechster = () => nextSetPreview({ session: plan, entries }, "i1", byId, opts);
    const vorschau = naechster();
    assert.equal(vorschau.kind, "satz");
    assert.equal(vorschau.gleich, false);
    assert.equal(vorschau.weight, "21.25");
    assert.equal(vorschau.reps, "8");
    entries.i2.find((s) => !s.warmup)!.weight = "21";
    assert.deepEqual(naechster(), { ...vorschau, weight: "21" });
  });

  it("berechnet die Prüfungsrampe und ihre Aufwärmsätze getrennt", () => {
    const entries = prefillEntries({ ...plan, variant: "exam" }, opts);
    assert.deepEqual(entries.i1.map((s) => s.weight), ["35", "55", "85", "95", "102.5"]);
    assert.deepEqual(entries.i2.map((s) => s.weight), ["7.5", "11.25", "17.5", "18.75", "21.25"]);
  });

  it("bleibt bei der Schätzung ohne Historie und beim Übungswechsel auf der passenden Stufe", () => {
    const frisch = prescForItem(ex("bench_db"), {
      ...opts, lastPerf: () => null,
      profile: { heightCm: 185, bodyweightKg: 95, experience: "fortgeschritten", goals: ["kraft"], injuries: [] },
    });
    assert.equal(frisch.w, "21.25");
    const vorher = prefillEntries(plan, opts);
    const neu = swapItem(plan, "i1", ex("goblet"));
    const nachher = reconcileEntries(vorher, plan, neu, opts);
    assert.equal(nachher.i1.find((s) => !s.warmup)?.weight, "21.25");
    assert.equal(nachher.i1.find((s) => s.warmup)?.weight, "8.75");
    assert.deepEqual(nachher.i2, vorher.i2);
  });

  it("leitet Eingabe und Live-Coach aus derselben Stufe ab und behält ohne Hantelstufe den Ortswert", () => {
    const hantel = ex("bench_db");
    const step = stufeFuerUebung(hantel, opts);
    assert.equal(step, 1.25);
    assert.equal(stufeFuerUebung(ex("bench_bar"), opts), 1.25);
    assert.equal(stufeFuerUebung(ex("cable_row"), opts), 2.5);
    assert.equal(stufeFuerUebung(hantel, { weightStep: 5 }), 5);
    assert.equal(stufeFuerUebung(hantel, { weightStep: 5, hantelStep: 0 }), 5);
    assert.equal(liveCoachGewicht(20, 21, step), 21.25);
    const hinweis = liveLine({
      ex: hantel, sets: [satz(20, hantel.repHigh, 4)], weightStep: step,
      readiness: NEUTRAL_SCALE, presc: prescForItem(hantel, opts), record: null,
    });
    assert.match(hinweis!.text, /21,25 kg/);
  });
});
