import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { coachCards, deloadSignal } from "@/lib/advisor";
import { buildBriefing } from "@/lib/briefing";
import { lageBlock } from "@/lib/coach-context";
import { fatigueState } from "@/lib/fatigue";
import { deloadAktiv, phaseState } from "@/lib/periodization";
import { weeklySetStats } from "@/lib/set-plan";
import { trainerContextBlock, trainerState } from "@/lib/trainer";
import type { AppSettings, LoggedSession, Readiness } from "@/lib/types";
import { einheit, ex, satz, uebung, warm } from "./helfer";

// Montag nach Umstellung auf Sommerzeit. Alle Abstände sind lokale Tage.
const ref = new Date(2026, 2, 30, 12);
function vor(tage: number, stunde = 10) {
  const d = new Date(ref);
  d.setDate(d.getDate() - tage);
  d.setHours(stunde);
  return d.toISOString();
}
const settings: AppSettings = { timeBudgetMin: 45, autoregOn: true };
const niedrig: Readiness = { sleep: 1, energy: 1, back: 2, score: 0.2 };
const allLib = [ex("leg_press")];
function kraft(age: number, sets = 3, rir = 2, extra: Partial<LoggedSession> = {}) {
  const s = Array.from({ length: sets }, () => satz(80, 10, rir));
  return einheit(age, [uebung("leg_press", s)], { date: vor(age), ...extra });
}
function rhythmus(tage: number[], wochen = 3) {
  return Array.from({ length: wochen }, (_, i) => tage.map((t) => 7 * i + t))
    .flat()
    .reverse();
}
const regelmaessig = rhythmus([0, 2, 4]);
const muede = (age: number) => kraft(age, 3, 1, { readiness: niedrig });
const schwer = regelmaessig.map(muede);

describe("Entlastung nach tatsächlichen Krafttagen", () => {
  for (const woche of [[1], [1, 4]]) {
    it(`empfiehlt bei ${woche.length === 1 ? "einem Krafttag" : "zwei Krafttagen"} pro Woche auch nach Monaten mit niedriger Tagesform keine Entlastung`, () => {
      const log = rhythmus(woche, 14).flatMap((t) => [muede(t), muede(t)]);
      const p = phaseState({}, log, ref);
      assert.deepEqual(p.strengthDays, Array(3).fill(woche.length));
      assert.equal(p.due, false);
      assert.equal(deloadSignal(p), null);
      assert.match(lageBlock({ phase: p }), /Keine Entlastungswoche vorschlagen/);
    });
  }

  it("prüft auch die jüngste Woche einzeln und lässt Montag nicht bei null beginnen", () => {
    const p = phaseState({}, schwer.slice(0, -1), ref);
    assert.deepEqual(p.strengthDays, [2, 3, 3]);
    assert.equal(p.due, false);
    assert.deepEqual(phaseState({}, schwer, ref).strengthDays, [3, 3, 3]);
  });

  it("zählt Arbeitssätze an verschiedenen lokalen Tagen, auch Sonntag kurz vor Mitternacht", () => {
    const log = [
      ...[0, 6, 7, 13, 14, 20, 21].map((t) => kraft(t)),
      { ...kraft(1), date: vor(1, 23) },
      { ...kraft(1), date: vor(1, 0) },
      { ...kraft(2), date: vor(0, 13) },
      { ...kraft(3), date: "ungültig" },
      { ...kraft(3), isBackReset: true },
      { ...kraft(4), isDeload: true },
      einheit(0, [], { date: vor(5) }),
      einheit(0, [uebung("leg_press", [warm(30), satz(10, 0)])], { date: vor(5) }),
      einheit(0, [{ id: "rad", name: "Rad", unit: "Min", sets: [satz(0, 20)] }], { date: vor(5) }),
    ];
    assert.deepEqual(phaseState({}, log, ref).strengthDays, [3, 2, 2]);
  });

  it("erkennt eine Pause über die Fenstergrenzen hinweg", () => {
    const p = phaseState({}, [0, 1, 2, 11, 12, 13, 14, 16, 18].map(muede), ref);
    assert.deepEqual(p.strengthDays, [3, 3, 3]);
    assert.equal(p.due, false);
    assert.match(p.reason, /Trainingspause/);
  });

  it("springt nach vier Wochen Pause und einer frischen Einheit nicht auf hohe Belastung", () => {
    const alt = regelmaessig.map((t) => muede(t + 30));
    const neu = [...alt, kraft(0)];
    for (const log of [alt, neu]) {
      const p = phaseState(settings, log, ref);
      assert.equal(p.returning, true);
      assert.equal(p.due, false);
      assert.equal(fatigueState(log, [], ref).enough, false);
      const cards = coachCards({
        log,
        allLib,
        settings,
        phase: p,
        seeDoctor: false,
        muscleVolumes: [],
        cardio: [],
        body: [],
      });
      assert.ok(
        !cards.some(
          (c) => c.action === "exam" || c.action === "deload" || c.kind === "volume-bump",
        ),
      );
    }
  });

  it("empfiehlt selbst bei zwölf regelmäßigen Wochen ohne Ermüdungszeichen keine Kalenderpause", () => {
    const p = phaseState(
      {},
      rhythmus([0, 2, 4], 12).map((t) => kraft(t, 3, 1)),
      ref,
    );
    assert.equal(p.due, false);
    assert.equal(p.phase, "intensiv");
  });

  it("ein schlechter Tag oder veraltete Check-ins reichen auch bei mehreren Einträgen nicht", () => {
    const log = regelmaessig.map((t) => (t === 0 || t >= 7 ? muede(t) : kraft(t)));
    log.push(muede(0));
    assert.equal(phaseState({}, log, ref).due, false);
  });

  it("erkennt wiederholt schlechte Tagesform als Vorschlag, noch ohne aktive Entlastung", () => {
    const p = phaseState({}, schwer, ref);
    assert.equal(p.due, true);
    assert.notEqual(p.phase, "entlastung");
    assert.match(p.reason, /Tagesform/);
    assert.equal(deloadSignal(p)?.action, "deload");
    assert.match(lageBlock({ phase: p }), /noch nicht gestartet/);
  });

  it("wertet mindestens 30 % mehr Arbeitssätze nur zusammen mit mehreren harten Tagen", () => {
    const last = (rir: number, extra: number) =>
      phaseState(
        {},
        regelmaessig.map((t) =>
          kraft(t, t === 0 || t === 7 || t === 14 ? 4 + (t === 0 ? extra : 0) : 3, rir),
        ),
        ref,
      );
    assert.equal(last(1, 2).due, false);
    assert.equal(last(3, 3).due, false);
    assert.equal(last(1, 3).due, true);
    assert.match(last(1, 3).reason, /13 Sätze/);
  });

  it("respektiert bestätigte sieben Tage, verhindert direkte Wiederholung und ignoriert künftige Startdaten", () => {
    assert.equal(deloadAktiv({ lastDeloadDate: vor(-1) }, ref), false);
    assert.equal(deloadAktiv({ lastDeloadDate: "ungültig" }, ref), false);
    const p = phaseState({ lastDeloadDate: vor(1) }, schwer, ref);
    assert.equal(p.phase, "entlastung");
    assert.equal(deloadSignal(p), null);
    assert.equal(phaseState({ lastDeloadDate: vor(10) }, schwer, ref).due, false);
    assert.equal(phaseState({ lastDeloadDate: vor(30) }, schwer, ref).due, true);
  });

  it("hält Trainer, Wochenbericht und KI-Vorgaben vor und nach Bestätigung konsistent", () => {
    for (const aktiv of [false, true]) {
      const opts = {
        log: schwer,
        allLib,
        settings: { ...settings, lastDeloadDate: aktiv ? vor(1) : undefined },
        cardio: [],
        body: [],
        ref,
      };
      const b = buildBriefing(opts);
      const t = trainerState({
        ...opts,
        phase: b.phase,
        fatigue: b.fatigue,
        weekSets: weeklySetStats(schwer, ref),
        muscleVolumes: [],
        seeDoctor: false,
        todayReadiness: null,
        cardioLevel: "none",
        recTpl: { key: "today", name: "Training", focus: "", slots: [] },
        recList: [],
        estimatedMin: 45,
        weekCount: 1,
        daysAgo: 0,
        storedTargets: {
          kw: 14,
          weekKey: "2026-03-30",
          sessionsTarget: 3,
          setsTarget: 50,
          prExId: "leg_press",
        },
      });
      assert.equal(t.directive.kind, aktiv ? "deload-active" : "deload");
      assert.match(b.facts, aktiv ? /Entlastungswoche läuft/ : /noch nicht gestartet/);
      assert.doesNotMatch(b.facts, /Unter Ziel, beim Planen bevorzugen/);
      assert.doesNotMatch(trainerContextBlock(t), /Rekord 0|Sätze \d+\/50|Woche 9/);
      assert.doesNotMatch(b.coachNote, /Häng|Steigere/);
    }
  });
});
