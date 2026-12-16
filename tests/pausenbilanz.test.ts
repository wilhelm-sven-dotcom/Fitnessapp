import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { korrigiereSatz, shiftRest, type ActiveSessionState } from "@/lib/active-session";
import { STUDIO_EQUIP } from "@/lib/exercises";
import { lernePause, pauseBestaetigt, pausenBilanzen, starteSatzpause } from "@/lib/lernpausen";
import type { LoggedSession } from "@/lib/types";
import { einheit, ex, satz, uebung } from "./helfer";

const ort = { id: "studio", name: "Studio", equip: STUDIO_EQUIP };
const presse = ex("chest_press_machine");
const ziel = { basis: 120, plus: 30 } as const;
const offen = () => [satz(50, 10, 2), { weight: "50", reps: "" }];
const jetzt = Date.now();
function tag(tage: number, sek: number, wdh: number, atlas = false, rir = 2) {
  return einheit(tage, [{
    ...uebung(presse.id, [satz(50, 10, 2), {
      ...satz(50, wdh, rir), pauseDavorSek: sek, ...(atlas && { pauseAtlas: ziel }),
    }]),
    modell: "lf:ss-cp",
  }], { ortId: ort.id });
}
const start = () => [4, 8, 12, 16, 20, 24].map((n, i) => i % 2 ? tag(n, 150, 10) : tag(n, 120, 8));
const lernen = (log: LoggedSession[]) => lernePause(log, presse, ort, undefined, offen(), 0, jetzt);
const anzeigen = (log: LoggedSession[]) => pausenBilanzen(log, [presse], ort, {}, jetzt);

describe("ATLAS erkennt eingehaltene Pausenempfehlungen", () => {
  it("verknüpft nur bestätigte, annähernd eingehaltene Vorschläge mit dem Folgesatz", () => {
    const st: ActiveSessionState = {
      session: { id: "kraft", date: "2026-03-19", source: "manuell", schemaVersion: 1,
        name: "Studio", focus: "", briefing: "", createdAt: "2026-03-19T13:00:00Z",
        items: [{ id: "p", exerciseId: presse.id, sets: 2, repLow: 8, repHigh: 12, why: "", intro: "" }] },
      phase: "exercise", currentIndex: 0, entries: { p: offen() },
      startedAt: "2026-03-19T13:00:00Z", schemaVersion: 1, backSafe: false,
    };
    const aktiv = starteSatzpause(st, "p", 0, 120, { plus: 30, tage: 6 }, jetzt);
    const messen = (sek: number, rest = aktiv.rest) => {
      const ende = pauseBestaetigt({ ...aktiv, rest }, jetzt + sek * 1000);
      ende.entries = { p: [satz(50, 10, 2), satz(50, 9, 2)] };
      return starteSatzpause(ende, "p", 1, 120, undefined, jetzt + (sek + 30) * 1000);
    };
    const fertig = messen(152);
    assert.deepEqual(fertig.entries.p[1].pauseAtlas, ziel);
    assert.equal(fertig.entries.p[1].pauseDavorSek, 152);
    assert.equal(korrigiereSatz(fertig, "p", 0, null).entries.p[1].pauseAtlas, undefined);
    assert.equal(messen(117).entries.p[1].pauseAtlas, undefined);
    assert.equal(messen(150, shiftRest(aktiv.rest!, 15, jetzt)).entries.p[1].pauseAtlas, undefined);
  });

  it("trennt freie Pausen von Tests und übernimmt die längere Pause erst nach zwei Erfolgen", () => {
    assert.deepEqual(anzeigen(start()), []);
    const log = [...start(), tag(3, 148, 10, true)];
    assert.equal(anzeigen(log)[0].status, "In Prüfung");
    assert.ok(!lernen(log)?.bestaetigt);
    log.push(tag(1, 152, 10, true));
    assert.deepEqual(lernen(log.reverse()), { plus: 30, tage: 8, bestaetigt: true });
    const [bilanz] = anzeigen(log);
    assert.equal(bilanz.status, "Übernommen");
    assert.deepEqual(bilanz.vergleich, { kurz: { sek: 120, wdh: 8 }, lang: { sek: 150, wdh: 10 } });
    log[0].exercises[0].sets[1].reps = "7";
    assert.equal(lernen(log), undefined);
    assert.equal(anzeigen(log)[0].status, "Standard");
  });

  it("beendet Versuche bei Leistungsabfall, fehlender Reserve und zweimal ausbleibendem Erfolg", () => {
    for (const tests of [
      [tag(1, 150, 7, true)],
      [tag(1, 150, 10, true, 0)],
      [tag(1, 150, 8, true), tag(2, 150, 8, true)],
      [tag(1, 150, 9, true, 1), tag(2, 150, 9, true, 1)],
    ]) assert.equal(lernen([...start(), ...tests]), undefined);
  });

  it("zeigt bei Curls die tatsächlichen Folgesätze für 90 und 120 Sekunden Pause", () => {
    const curl = ex("curl");
    const log = [...start(), tag(1, 150, 10, true), tag(2, 150, 10, true)];
    for (const s of log) {
      const u = s.exercises[0];
      u.id = curl.id;
      delete u.modell;
      const [a, b] = u.sets;
      a.weight = b.weight = "12";
      b.pauseDavorSek = b.pauseDavorSek! - 30;
      if (b.pauseAtlas) b.pauseAtlas = { basis: 90, plus: 30 };
    }
    const [bilanz] = pausenBilanzen(log, [curl], ort, {}, jetzt);
    assert.equal(bilanz.status, "Übernommen");
    assert.deepEqual(bilanz.vergleich, { kurz: { sek: 90, wdh: 8 }, lang: { sek: 120, wdh: 10 } });
  });

  it("mischt weder Geräte, Ausführung, Tagesform noch mehrere Versuche am selben Tag", () => {
    const log = [...start(), tag(1, 150, 10, true), tag(1, 150, 10, true)];
    assert.equal(anzeigen(log)[0].anzahl, 1);
    assert.deepEqual(pausenBilanzen(log, [presse], ort, { [presse.id]: "Breiter Griff" }), []);
    assert.deepEqual(pausenBilanzen(log, [presse], { ...ort, equip: [] }, {}), []);
    assert.equal(lernePause(log, presse, ort, undefined, offen(), 0, jetzt,
      { sleep: 3, energy: 3, back: 3, score: 1 }), undefined);
  });
});
