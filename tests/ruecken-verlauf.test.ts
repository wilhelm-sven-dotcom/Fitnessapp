import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  beantworteMorgen, morgenCheck, rueckenBilanz, stabiDosis, type MorgenWahl,
} from "@/lib/ruecken-verlauf";
import { todayKey } from "@/lib/session-model";
import type { LoggedSession, SessionExercise } from "@/lib/types";
import { einheit, satz, uebung, warm } from "./helfer";

// 29. März 2026 ist in Deutschland ein 23-Stunden-Tag.
const tag = (alter: number, std = 12) => new Date(2026, 2, 30 - alter, std, 15);
const ref = tag(0, 0);
const gestern = todayKey(tag(1));
const brust = () => uebung("chest_press_machine", [warm(15), satz(50, 9)]);
const beine = () => uebung("leg_press", [satz(90, 12)]);
const termin = (alter: number, wert?: MorgenWahl, training = brust()): LoggedSession =>
  einheit(0, [training], { date: tag(alter).toISOString(), backTraffic: "green",
    ...(wert && { rueckenDanach: { tag: todayKey(tag(alter - 1)), wert } }) });

describe("Rücken am nächsten Morgen", () => {
  it("bindet die Antwort an den Folgetag vor Ort, auch über die Zeitumstellung", () => {
    const log = [termin(1), termin(2), termin(1, undefined, beine())];
    const original = structuredClone(log);
    assert.deepEqual(morgenCheck(log, ref), { gestern, wert: undefined, schonen: false });
    const bewertet = beantworteMorgen(log, gestern, "yellow", ref)!;
    assert.deepEqual(log, original);
    assert.deepEqual(bewertet[0].rueckenDanach, { tag: "2026-03-30", wert: "yellow" });
    assert.deepEqual(bewertet[2].rueckenDanach, bewertet[0].rueckenDanach);
    assert.equal(bewertet[1], log[1]);
    assert.deepEqual(morgenCheck(bewertet, ref), { gestern, wert: "yellow", schonen: true });
    assert.equal(beantworteMorgen(log, gestern, "green", tag(-1)), null);
    assert.equal(beantworteMorgen(log, gestern, "ungültig" as MorgenWahl, ref), null);
  });

  it("fragt nur bei gültigem Krafttraining und vor der nächsten Kraftbelastung", () => {
    for (const e of [
      { ...brust(), unit: "Min" as const }, { ...brust(), sets: [warm(15)] },
      { ...brust(), sets: [satz(15, Infinity)] }, { ...brust(), sets: [satz(15, 0)] },
      { ...brust(), sets: undefined } as unknown as SessionExercise,
    ]) {
      const keinKrafttraining = termin(1, undefined, e);
      assert.equal(morgenCheck([keinKrafttraining], ref), null);
      assert.equal(beantworteMorgen([keinKrafttraining, termin(1)], gestern, "red", ref)![0], keinKrafttraining);
    }
    assert.equal(morgenCheck([{ ...termin(1), exercises: undefined } as unknown as LoggedSession], ref), null);
    assert.equal(morgenCheck([termin(1), termin(0)], tag(0, 18)), null);
    assert.equal(morgenCheck([termin(1, "red"), termin(0)], tag(0, 18))?.schonen, true);
    assert.equal(morgenCheck([termin(1, undefined, { ...brust(), unit: "Sek" })], ref)?.gestern, gestern);
  });

  it("wertet fehlende und widersprüchliche Angaben über mehrere Einheiten vorsichtig und korrigierbar aus", () => {
    const daten = [termin(1, "green"), termin(1, "red"), termin(1), termin(1, "ausgelassen")];
    for (const log of [daten, [...daten].reverse()]) {
      assert.deepEqual(morgenCheck(log, ref), { gestern, wert: "red", schonen: true });
      assert.deepEqual(rueckenBilanz(log, ref), { gesamt: 1, auffaellig: 1, wiederholt: false, muster: [] });
      const neu = beantworteMorgen(log, gestern, "green", ref)!;
      assert.equal(morgenCheck(neu, ref)?.schonen, false);
      assert.equal(rueckenBilanz(neu, ref).auffaellig, 0);
      assert.equal(rueckenBilanz(beantworteMorgen(neu, gestern, "ausgelassen", ref)!, ref).gesamt, 0);
    }
  });
});

describe("Rückmeldungen im Verlauf", () => {
  const beispiel = () => [
    termin(2, "red"), termin(5, "yellow"), termin(8, "green"),
    ...[4, 6, 12].map(t => termin(t, "green", beine())),
  ];
  it("zählt dokumentierte Tage innerhalb von zwölf Wochen und trennt direkte von späteren Rückmeldungen", () => {
    const falscherTag = { ...termin(2), rueckenDanach: termin(1, "red").rueckenDanach };
    const direkt = { ...termin(3), backTraffic: "yellow" as const };
    const alt = [termin(85, "red"), termin(0, "red"), termin(-2, "red"), termin(7, "ausgelassen"), falscherTag];
    assert.deepEqual(rueckenBilanz([...alt, direkt, termin(84, "green")], ref),
      { gesamt: 1, auffaellig: 0, wiederholt: false, muster: [] });
    assert.equal(rueckenBilanz([direkt, termin(1, "yellow")], ref).wiederholt, true);
    assert.equal(rueckenBilanz([direkt, termin(20, "yellow")], ref).wiederholt, false);
  });

  it("zeigt erst nach je drei Vergleichstagen ein Muster, vermeidet Doppelzählung und trennt Gerätemodelle", () => {
    const daten = beispiel();
    const bericht = rueckenBilanz([...daten, daten[0]], ref);
    assert.equal(bericht.gesamt, 6);
    assert.equal(bericht.auffaellig, 2);
    assert.equal(bericht.wiederholt, true);
    assert.deepEqual(bericht.muster, [{ name: brust().name, mit: 3, nach: 2, ohne: 3, sonst: 0, abstand: 2 / 3 }]);
    assert.deepEqual(rueckenBilanz(daten.slice(0, -1), ref).muster, []);
    const andereStation = termin(6, "green", { ...brust(), modell: "lf:ss-cpx" });
    assert.deepEqual(rueckenBilanz([...daten, andereStation], ref).muster, []);
    daten[0].exercises[0].note = "Anderer Griff";
    assert.deepEqual(rueckenBilanz(daten, ref).muster, []);
  });

  it("berücksichtigt den freiwilligen Abschluss und lehnt zu geringe Unterschiede ab", () => {
    const daten = beispiel();
    for (const s of daten.slice(0, 3)) s.rueckenStabi = [{ id: "deadbug", proSeite: 3 }];
    assert.ok(rueckenBilanz(daten, ref).muster.some(m => m.name === "Dead Bug"));
    daten.push(termin(10, "red", beine()), termin(16, "yellow", beine()));
    assert.deepEqual(rueckenBilanz(daten, ref).muster, []);
  });
});

describe("Persönliche Wiederholungen im freiwilligen Abschluss", () => {
  const stabi = (alter: number, proSeite = 4, wert: MorgenWahl = "green"): LoggedSession =>
    ({ ...termin(alter, wert), rueckenStabi: [{ id: "deadbug", proSeite }] });
  const menge = (...log: LoggedSession[]) => stabiDosis(log, "deadbug", ref).menge;
  it("erhöht erst nach drei verschiedenen, jeweils zweimal gut bewerteten Tagen um maximal eine je Seite", () => {
    assert.equal(menge(), 4);
    assert.equal(menge(stabi(4), stabi(4), stabi(2)), 4);
    assert.equal(menge(stabi(4), stabi(2), stabi(9)), 5);
    assert.equal(menge(stabi(4, 3), stabi(2, 4), stabi(9, 4)), 4);
    assert.equal(menge(stabi(4, 6), stabi(2, 6), stabi(9, 6)), 6);
    assert.equal(stabiDosis([stabi(2), stabi(4), stabi(9)], "birddog", ref).menge, 4);
  });

  it("steigert weder nach einer Lücke oder Trainingspause noch bei fehlender Rückmeldung", () => {
    assert.equal(menge(stabi(14), stabi(16), stabi(18)), 4);
    assert.equal(menge(stabi(2), stabi(16), stabi(18)), 4);
    assert.equal(menge(stabi(34, 2), stabi(37, 2), stabi(40, 2)), 2);
    assert.equal(menge(stabi(47, 1)), 1);
    assert.equal(menge(stabi(2, 2, "ausgelassen"), stabi(4), stabi(6)), 2);
    assert.equal(menge({ ...stabi(2, 1), rueckenDanach: undefined }, stabi(4), stabi(6)), 1);
    assert.equal(menge({ ...stabi(2, 3), backTraffic: undefined }, stabi(4), stabi(6)), 3);
    assert.equal(menge(stabi(2), stabi(4, 4, "ausgelassen"), stabi(6), stabi(8)), 4);
  });

  it("beachtet Beschwerden am selben Tag, direkt nach dem Training und am Folgetag", () => {
    assert.equal(menge(stabi(2), termin(2, "yellow"), stabi(4), stabi(6)), 2);
    assert.equal(menge({ ...stabi(2), backTraffic: "red" }, stabi(4), stabi(6)), 2);
    assert.equal(menge(stabi(2, 1, "red"), stabi(4), stabi(6)), 1);
    assert.equal(menge(termin(2, "yellow"), stabi(5, 1)), 1);
    assert.equal(menge(stabi(2), termin(3, "yellow"), stabi(4), stabi(6)), 4);
  });
});
