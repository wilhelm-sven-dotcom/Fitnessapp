import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { itemExercise, planZumStart, prefillFor, prescForItem } from "@/lib/active-session";
import { LIB } from "@/lib/exercises";
import { gewichtsstufe } from "@/lib/orte";
import { pauseStufe, presc, reqOk } from "@/lib/progression";
import { NEUTRAL_SCALE, scaleFor } from "@/lib/readiness";
import { generateFallbackSession } from "@/lib/session-fallback";
import { hinweisHeute, technikTipp } from "@/lib/technik";
import { requestAtlasSession } from "@/lib/today-session";
import { liveLine } from "@/lib/trainer";
import { einheit, ex, hasStudio, hasZuhause, satz, uebung, warm } from "./helfer";

const presse = ex("leg_press");
const leistung = { date: "2026-04-04", sets: [warm(20), satz(100, 10), satz(100, 10)] };
const item = {
  id: "i1",
  exerciseId: presse.id,
  repLow: 6,
  repHigh: 10,
  sets: 2,
  why: "",
  intro: "",
};
const basis = { allLib: LIB, has: hasStudio, log: [], budgetMin: 45 };
const opts = {
  allLib: LIB,
  daysAgo: 4,
  weightStep: 5,
  scale: NEUTRAL_SCALE,
  lastPerf: () => leistung,
};

describe("Vorschau, Vorbelegung und Training", () => {
  it("verzichtet bei Schonung auf Extrasätze und die schwere Prüfungsrampe", () => {
    const exam = generateFallbackSession({ ...basis, variant: "exam" });
    const schauen = (form: typeof NEUTRAL_SCALE, ruecken = false, regulaer = true) =>
      planZumStart(exam, LIB, hasStudio, form, 45, ruecken, regulaer);
    assert.ok(exam.items.length > 0);
    assert.equal(schauen(NEUTRAL_SCALE).variant, "exam");
    const leicht = schauen(scaleFor("low"));
    assert.equal(leicht.variant, "normal");
    assert.ok(leicht.items.every(it => it.sets === 2));
    for (const s of [schauen(scaleFor("high"), true), schauen(scaleFor("high"), false, false)]) {
      assert.equal(s.variant, "normal");
      assert.equal(s.items[0].sets, exam.items[0].sets);
    }
    assert.equal(exam.variant, "exam");
  });

  it("steigert an Life-Fitness-Maschinen von 100 auf 102,5 kg und rundet auch die Aufwärmsätze", () => {
    const weightStep = gewichtsstufe({ nurLifeFitness: true, weightStep: 5 }, { weightStep: 1.25 });
    const ctx = { ...opts, weightStep };
    const ziel = prescForItem(itemExercise(presse, item), ctx);
    assert.equal(ziel.w, "102.5");
    const saetze = prefillFor(item, presse, ctx, true);
    assert.deepEqual(saetze.map((s) => s.weight), ["40", "67.5", ziel.w, ziel.w]);
  });

  it("verwendet das Ziel der Einheit auch bei abweichenden Sätzen und Wiederholungen", () => {
    const eingeplant = itemExercise(presse, item);
    const vorschlag = prescForItem(eingeplant, opts);
    assert.equal(vorschlag.w, "105");
    assert.equal(prescForItem(presse, opts).w, "100");
    assert.equal(prefillFor(item, presse, opts, false)[0].weight, vorschlag.w);
    const arbeit = prefillFor(item, presse, opts).filter((s) => !s.warmup);
    assert.deepEqual(
      arbeit.map((s) => s.weight),
      ["105", "105"],
    );
  });

  it("berücksichtigt sowohl die Trainingspause als auch die Tagesform", () => {
    const ctx = { ...opts, daysAgo: 35, scale: scaleFor("low"), pause: pauseStufe(35) };
    const ziel = prescForItem(itemExercise(presse, item), ctx);
    assert.equal(ziel.w, "85");
    assert.equal(prefillFor(item, presse, ctx, false)[0].weight, ziel.w);
  });

  it("macht bei Entlastung aus einem einzigen Satz keine zwei", () => {
    const start = { ...generateFallbackSession(basis), items: [{ ...item, sets: 1 }] };
    assert.equal(planZumStart(start, LIB, hasStudio, scaleFor("low"), 45, false).items[0].sets, 1);
    assert.equal(start.items[0].sets, 1);
  });

  it("erfindet bei reinen Wiederholungsdaten keine Gewichtssteigerung", () => {
    const lp = { ...leistung, sets: [satz("", 10), satz("", 10)] };
    const v = presc(itemExercise(presse, item), lp);
    assert.equal(v.w, "");
    assert.equal(v.suggestedWeight, undefined);
    assert.notEqual(v.reason, "up");
  });
});

describe("Anleitung und ATLAS", () => {
  it("enthält bei jeder der 40 Studioübungen drei Schritte und einen eigenen Kontrollpunkt", () => {
    const studio = LIB.filter((e) => reqOk(e, hasStudio));
    assert.equal(studio.length, 40);
    for (const e of studio) {
      assert.equal(e.steps.length, 3, e.id);
      assert.ok(
        technikTipp(e) && technikTipp(e) !== e.cue && !e.steps.includes(technikTipp(e)),
        e.id,
      );
    }
    assert.match(technikTipp(ex("assisted_chin")), /Mehr Gegengewicht/);
    assert.match(technikTipp(ex("assisted_dip")), /Mehr Gegengewicht/);
    assert.notEqual(technikTipp(ex("leg_curl")), technikTipp(ex("seated_leg_curl")));
  });

  it("nutzt bei eigenen Übungen nur die hinterlegten Hinweise", () => {
    assert.equal(
      technikTipp({ ...presse, custom: true, steps: [], cue: "Meine Anleitung" }),
      "Meine Anleitung",
    );
    assert.equal(technikTipp({ ...presse, custom: true, steps: ["Korrekt"], cue: "Korrekt" }), "");
  });

  it("unterscheidet Aufwärmen, Anstrengung und Rückenschonung", () => {
    assert.match(
      hinweisHeute(presse, { ...leistung, sets: [warm(20)] }, false) ?? "",
      /Noch keine/,
    );
    assert.equal(hinweisHeute(presse, leistung, false), null);
    const schwer = { ...leistung, sets: [satz(0, 6, 0)] };
    assert.match(hinweisHeute(ex("assisted_chin"), schwer, false) ?? "", /mehr Gegengewicht/);
    assert.match(hinweisHeute(ex("rdl_db"), schwer, true) ?? "", /schonenderen Ersatz/);
  });

  it("verwendet die echte Gewichtsstufe und drängt bei Entlastung oder Erschöpfung nicht zum Rekord", () => {
    const live = {
      ex: presse,
      sets: [satz(100, presse.repHigh, 4)],
      weightStep: 5,
      readiness: NEUTRAL_SCALE,
      presc: presc(presse, leistung),
      record: null,
    };
    assert.match(liveLine(live)!.text, /105 kg/);
    assert.match(liveLine({ ...live, weightStep: 1.25 })!.text, /101,25 kg/);
    assert.equal(liveLine({ ...live, readiness: scaleFor("low") })!.kind, "readiness");
    assert.equal(
      liveLine({ ...live, lastPerf: leistung, sets: [satz(120, 12, 0)] })!.tone,
      "watch",
    );
    assert.equal(
      liveLine({ ...live, ex: ex("plank"), sets: [{ ...satz("", 30), intensity: 5 }] })!.tone,
      "watch",
    );
  });
});

describe("Begründung und Schonung", () => {
  it("verwechselt die Priorität bei unbekannter Historie nicht mit sieben Tagen Pause", () => {
    const leer = generateFallbackSession(basis);
    assert.ok(leer.items.length >= 3);
    assert.ok(leer.items.every((it) => !it.why.includes("Tage nicht dran")));
    const log = [
      einheit(12, [uebung("leg_press", [satz(100, 8)])]),
      einheit(1, [uebung("leg_press", [warm(20)])]),
    ];
    const plan = generateFallbackSession({ ...basis, allLib: [presse], log });
    assert.match(plan.items[0].why, /12 Tage/);
  });

  it("setzt bei knappem Geräteangebot keine rückenkritische Übung wieder ein", () => {
    const allLib = [ex("rdl_db"), ex("hip_thrust"), ex("crunch", { backCaution: true })];
    const leer = generateFallbackSession({ ...basis, allLib, has: hasZuhause, backSafe: true });
    assert.deepEqual(leer.items, []);
    const plan = generateFallbackSession({
      ...basis,
      allLib: [...allLib, ex("pushup")],
      has: hasZuhause,
      backSafe: true,
    });
    assert.deepEqual(
      plan.items.map((it) => it.exerciseId),
      ["pushup"],
    );
  });

  it("verwendet für ATLAS bei zu wenigen passenden Übungen den lokalen Plan", async () => {
    const allLib = ["rdl_db", "hip_thrust", "pushup", "goblet", "bench_db"].map((id) => ex(id));
    const r = await requestAtlasSession({
      ...basis,
      allLib,
      has: hasZuhause,
      body: [],
      cardio: [],
      backSafe: true,
    });
    assert.deepEqual(r, { fehler: "schonung" });
  });
});
