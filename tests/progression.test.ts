import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  liveCoachGewicht,
  pauseStufe,
  presc,
  rirAdjust,
  stufeHoch,
  stufeRunter,
  warmupSets,
} from "@/lib/progression";
import { ex, satz, warm } from "./helfer";

// Beinpresse mit dem Plan 3 × 10–12.
const presse = ex("leg_press", { sets: 3, repLow: 10, repHigh: 12 });
const lp = (sets: ReturnType<typeof satz>[]) => ({ sets, date: new Date().toISOString() });

describe("Gewichtsstufen", () => {
  it("geht auf dem Raster der Stufe hoch und runter", () => {
    assert.equal(stufeHoch(40, 2.5), 42.5);
    assert.equal(stufeRunter(40, 2.5), 37.5);
    assert.equal(stufeHoch(40, 5), 45);
    assert.equal(stufeRunter(40, 5), 35);
    assert.equal(stufeHoch(81.25, 1.25), 82.5);
  });

  it("springt von einem Zwischenwert auf die nächste Rasterstufe, nicht zwei weiter", () => {
    assert.equal(stufeHoch(22.5, 5), 25);
    assert.equal(stufeRunter(22.5, 5), 20);
  });

  it("fällt nie unter eine Stufe", () => {
    assert.equal(stufeRunter(2.5, 2.5), 2.5);
    assert.equal(stufeRunter(5, 5), 5);
  });

  it("vermeidet beim Aufwärmen 0 kg, gleiche Zwischenstufen und die volle Last", () => {
    assert.deepEqual(warmupSets(5, 5), []);
    assert.deepEqual(warmupSets(10, 5), [warm(5)]);
    assert.deepEqual(warmupSets(100, 5), [warm(40), warm(65)]);
  });
});

describe("Lastkorrektur des Live-Coachs", () => {
  it("begrenzt auch nach dem Runden beide Richtungen auf die zulässigen Stufen", () => {
    assert.equal(liveCoachGewicht(40, 44, 2.5), 42.5);
    assert.equal(liveCoachGewicht(40, 36, 2.5), 37.5);
    assert.equal(liveCoachGewicht(40, 44, 1.25), 43.75);
    assert.equal(liveCoachGewicht(100, 90, 5), 90);
    assert.equal(liveCoachGewicht(100, 102.5, 2.5), 102.5);
  });

  it("erlaubt bei kleinen Lasten einen Schritt und verwirft 0 kg", () => {
    assert.equal(liveCoachGewicht(10, 12.5, 2.5), 12.5);
    assert.equal(liveCoachGewicht(10, 7.5, 2.5), 7.5);
    assert.equal(liveCoachGewicht(2.5, 1, 2.5), undefined);
  });

  it("verwirft zu große Änderungen bereits vor dem Runden", () => {
    assert.equal(liveCoachGewicht(40, 44.25, 2.5), undefined);
    assert.equal(liveCoachGewicht(40, 35.75, 2.5), undefined);
    assert.equal(liveCoachGewicht(10, 13, 2.5), undefined);
    assert.equal(liveCoachGewicht(10, 7, 2.5), undefined);
  });

  it("verwirft wirkungslose oder durch Rundung umgekehrte Änderungen", () => {
    assert.equal(liveCoachGewicht(40, 40, 2.5), undefined);
    assert.equal(liveCoachGewicht(40, 41, 2.5), undefined);
    assert.equal(liveCoachGewicht(41, 41, 2.5), undefined);
    assert.equal(liveCoachGewicht(42, 41.5, 2.5), undefined);
  });

  it("verwirft ungültige Gewichte und Schrittweiten", () => {
    for (const wert of [0, -1, NaN, Infinity]) {
      assert.equal(liveCoachGewicht(wert, 42.5, 2.5), undefined);
      assert.equal(liveCoachGewicht(40, wert, 2.5), undefined);
      assert.equal(liveCoachGewicht(40, 42.5, wert), undefined);
    }
  });
});

describe("Früher steigern (rirAdjust)", () => {
  it("steigert, wenn alle Sätze oben in der Spanne sind und 1–2 in Reserve bleiben", () => {
    const r = rirAdjust(presse, [satz(100, 12, 2), satz(100, 12, 2), satz(100, 12, 1)]);
    assert.deepEqual(r, { weight: 102.5, repTarget: 10, reason: "up" });
  });

  it("steigert weiter bei 3 in Reserve, auch unterhalb der oberen Grenze", () => {
    const r = rirAdjust(presse, [satz(100, 10, 3), satz(100, 10, 3), satz(100, 10, 4)]);
    assert.deepEqual(r, { weight: 102.5, repTarget: 10, reason: "up" });
  });

  it("hält das Gewicht und fordert eine Wiederholung mehr, solange nicht alle Sätze oben sind", () => {
    const r = rirAdjust(presse, [satz(100, 12, 2), satz(100, 11, 2), satz(100, 10, 1)]);
    assert.deepEqual(r, { weight: 100, repTarget: 12, reason: "rep" });
  });

  it("hält statt zu senken, wenn alle Sätze oben sind, aber einer am Versagen war", () => {
    const r = rirAdjust(presse, [satz(100, 12, 2), satz(100, 12, 1), satz(100, 12, 0)]);
    assert.deepEqual(r, { weight: 100, repTarget: 12, reason: "hold" });
  });

  it("senkt eine Stufe, wenn ein Satz am Versagen war und die Spanne nicht geschafft ist", () => {
    const r = rirAdjust(presse, [satz(100, 10, 1), satz(100, 9, 0), satz(100, 8, 0)]);
    assert.deepEqual(r, { weight: 97.5, repTarget: 10, reason: "down" });
  });

  it("nimmt die eingestellte Gewichtsstufe: 5 kg hoch, 5 kg runter", () => {
    const hoch = rirAdjust(presse, [satz(100, 12, 2), satz(100, 12, 2)], 5);
    assert.equal(hoch?.weight, 105);
    const runter = rirAdjust(presse, [satz(100, 9, 0), satz(100, 8, 0)], 5);
    assert.equal(runter?.weight, 95);
  });

  it("wertet einen einzelnen Satz oben nicht als Beleg für mehr Gewicht", () => {
    const r = rirAdjust(presse, [satz(100, 12, 2)]);
    assert.equal(r?.reason, "rep");
    assert.equal(r?.weight, 100);
  });

  it("zählt Aufwärmsätze nicht mit", () => {
    const r = rirAdjust(presse, [warm(40), warm(65), satz(100, 12, 2), satz(100, 12, 2)]);
    assert.equal(r?.reason, "up");
    assert.equal(r?.weight, 102.5);
  });

  it("gibt ohne RIR-Angaben nichts zurück (dann greift die Wiederholungsregel)", () => {
    assert.equal(rirAdjust(presse, [satz(100, 12), satz(100, 12)]), null);
  });
});

describe("Vorschlag (presc)", () => {
  it("schlägt nach einer sauberen Einheit oben in der Spanne die nächste Stufe vor", () => {
    const p = presc(presse, lp([satz(100, 12, 2), satz(100, 12, 2), satz(100, 12, 1)]));
    assert.equal(p.w, "102.5");
    assert.equal(p.r, "10");
    assert.equal(p.reason, "up");
  });

  it("„etwas leichter“ gibt bei 5-kg-Stufe wirklich weniger Gewicht", () => {
    const p = presc(presse, lp([satz(40, 9, 0), satz(40, 8, 0)]), { step: 5 });
    assert.equal(p.reason, "down");
    assert.equal(p.w, "35");
  });

  it("steigert ohne RIR-Angaben um die eingestellte Stufe, wenn alle Sätze oben sind", () => {
    const p = presc(presse, lp([satz(100, 12), satz(100, 12), satz(100, 12)]), { step: 5 });
    assert.equal(p.reason, "up");
    assert.equal(p.w, "105");
  });
});

describe("Nur vergleichbare Leistungen steigern", () => {
  it("nimmt bei wechselnder Last das häufigste Arbeitsgewicht und die dazugehörigen Wiederholungen", () => {
    const last = lp([warm(20), satz(100, 15, 3), satz(80, 10, 2), satz(80, 10, 2)]);
    const p = presc(presse, last);
    assert.equal(p.w, "80");
    assert.equal(p.r, "10");
    assert.equal(p.reason, "hold");
    assert.equal(presc(presse, last, { pause: "leichter", step: 1 }).w, "72");
  });

  it("bleibt bei gleich vielen Sätzen auf der kleineren Stufe, auch ohne RIR", () => {
    const last = lp([satz(100, 12), satz(80, 12)]);
    const p = presc({ ...presse, sets: 2 }, last);
    assert.equal(p.w, "80");
    assert.equal(p.reason, "hold");
  });

  it("steigert erst nach mehreren bestätigten Sätzen, wenn mehrere geplant sind", () => {
    for (const sets of [
      [satz(100, 10, 4)],
      [satz(100, 12, 4), satz(100, 12)],
      [satz(100, 12, 4), satz(100, 12, 3), { weight: "120", reps: "" }],
      [satz(100, 12, 4), satz(100, 12, 3), satz("", 12, 3)],
      [satz(100, 12, 4), satz(100, 0, 3)],
    ]) {
      const p = presc(presse, lp(sets));
      assert.equal(p.w, "100");
      assert.equal(p.reason, "hold");
    }
    const einzelsatz = { ...presse, sets: 1 };
    assert.equal(presc(einzelsatz, lp([satz(100, 12, 2)])).w, "102.5");
  });

  it("nutzt bei starken Schwankungen den typischen Satz statt der höchsten Zahl", () => {
    const p = presc(presse, lp([satz(100, 15), satz(100, 10), satz(100, 10)]));
    assert.equal(p.w, "100");
    assert.equal(p.r, "11");
    assert.equal(p.reason, "rep");
  });

  it("senkt bei durchgängig verfehltem Mindestziel die Last statt mehr als den Plan zu verlangen", () => {
    const p = presc(presse, lp([satz(100, 6), satz(100, 7), satz(100, 8)]));
    assert.equal(p.w, "97.5");
    assert.equal(p.r, "10");
    assert.equal(p.reason, "down");
  });

  it("steigert bei einem zu großen Sprung zuerst die Wiederholungen", () => {
    const p = presc(presse, lp([satz(20, 10, 3), satz(20, 10, 3)]), { step: 5 });
    assert.equal(p.w, "20");
    assert.equal(p.r, "11");
    assert.equal(p.reason, "rep");
  });

  it("rundet nach einem Wechsel der Gewichtsstufe beim Halten nicht nach oben", () => {
    const p = presc(presse, lp([satz(22.5, 11, 1), satz(22.5, 11, 1)]), { step: 5 });
    assert.equal(p.w, "20");
    assert.equal(p.reason, "down");
  });

  it("berechnet die Entlastung aus der trainierten Last und überspringt die Steigerung", () => {
    const last = lp([satz(100, 12, 2), satz(100, 12, 2)]);
    const p = presc(presse, last, { step: 5, loadMult: 0.6, cap: true });
    assert.equal(p.w, "60");
    assert.equal(p.r, "10");
    assert.equal(p.reason, "down");
    const klein = presc(presse, lp([satz(25, 12, 2), satz(25, 12, 2)]), { cap: true });
    assert.equal(klein.w, "25");
    assert.equal(klein.reason, "hold");
  });
});

describe("Halten, Körpergewicht und Unterstützung", () => {
  const plank = ex("plank", { sets: 3, repLow: 30, repHigh: 45 });
  const klimmzug = ex("assisted_chin", { sets: 3, repLow: 6, repHigh: 10 });
  const halt = (intensity: number) => ({ ...satz("", 40), intensity });

  it("macht die Haltezeit bei einem Satz am Limit kürzer, auch wenn andere leicht waren", () => {
    const p = presc(plank, lp([halt(1), halt(1), halt(5)]));
    assert.equal(p.r, "35");
    assert.equal(p.reason, "down");
    assert.equal(presc(plank, lp([halt(2), halt(2), halt(2)])).r, "45");
    assert.equal(presc(plank, lp([halt(1)])).r, "40");
  });

  it("überschreitet auch ohne Anstrengungsangabe die obere Grenze nicht", () => {
    for (const e of [plank, klimmzug]) {
      const p = presc(e, lp(Array.from({ length: 3 }, () => satz("", e.repHigh))));
      assert.equal(p.w, "");
      assert.equal(p.r, String(e.repHigh));
      assert.equal(p.reason, "hold");
    }
  });

  it("beginnt nach einer Pause am unteren Ende der Spanne und erhöht kein Gegengewicht", () => {
    const last = lp([satz(50, 9, 3), satz(50, 9, 3)]);
    const p = presc(klimmzug, last, { pause: "ruhig" });
    assert.equal(p.r, "6");
    assert.equal(p.w, "");
    assert.equal(p.reason, "lighter");
    assert.equal(presc(klimmzug, last).r, "10");
    assert.equal(presc(plank, lp([halt(2), halt(2)]), { pause: "leichter" }).r, "30");
  });
});

describe("Trainingslücke", () => {
  it("stuft nach Tagen seit der letzten Einheit ab", () => {
    assert.equal(pauseStufe(null), undefined);
    assert.equal(pauseStufe(6), undefined);
    assert.equal(pauseStufe(13), undefined);
    assert.equal(pauseStufe(14), "ruhig");
    assert.equal(pauseStufe(27), "ruhig");
    assert.equal(pauseStufe(28), "leichter");
    assert.equal(pauseStufe(90), "leichter");
  });

  it("läuft bis 13 Tage normal weiter", () => {
    const p = presc(presse, lp([satz(100, 12, 2), satz(100, 12, 2)]), { pause: pauseStufe(7) });
    assert.equal(p.reason, "up");
  });

  it("steigt ab 14 Tagen ruhig ein: gleiches Gewicht, unterste Wiederholungszahl", () => {
    const p = presc(presse, lp([satz(100, 12, 2), satz(100, 12, 2)]), { pause: "ruhig" });
    assert.equal(p.reason, "lighter");
    assert.equal(p.w, "100");
    assert.equal(p.r, "10");
    assert.match(p.line, /^Ruhig einsteigen/);
  });

  it("nimmt ab 28 Tagen 10 % weniger Gewicht", () => {
    const p = presc(presse, lp([satz(100, 12, 2), satz(100, 12, 2)]), { pause: "leichter" });
    assert.equal(p.reason, "lighter");
    assert.equal(p.w, "90");
    assert.equal(p.r, "10");
    assert.match(p.line, /10 % leichter/);
  });

  it("rundet die 10 % auf die Gewichtsstufe", () => {
    const p = presc(presse, lp([satz(42.5, 12, 2), satz(42.5, 12, 2)]), {
      pause: "leichter",
      step: 2.5,
    });
    assert.equal(p.w, "37.5");
  });
});
