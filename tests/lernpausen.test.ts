import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ladeTrainingsstand,
  nachPause,
  persistActiveState,
  shiftRest,
  type ActiveSessionState,
} from "@/lib/active-session";
import { LIB, STUDIO_EQUIP } from "@/lib/exercises";
import { lernePause, ohnePausenmessung, pauseBestaetigt, starteSatzpause } from "@/lib/lernpausen";
import { eindeutigesModell } from "@/lib/life-fitness";
import { sanitizeSessions } from "@/lib/sanitize";
import type { GymProfile, LoggedSession } from "@/lib/types";
import { einheit, ex, satz, uebung, warm } from "./helfer";
import { frischerSpeicher } from "./speicher-attrappe";

const katalog = new Map(LIB.map((e) => [e.id, e]));
const studio: GymProfile = { id: "gym_studio", name: "Studio", equip: STUDIO_EQUIP };
const id = "chest_press_machine";
const jetzt = Date.now();
const beginn = new Date(jetzt).toISOString();
const saetze = () => [warm(15), satz(50, 10, 2), { weight: "50", reps: "" }];
const start = (): ActiveSessionState => ({
  session: {
    id: "test",
    date: beginn.slice(0, 10),
    source: "manuell",
    createdAt: beginn,
    schemaVersion: 1,
    name: "Test",
    focus: "",
    briefing: "",
    items: [{ id: "p", exerciseId: id, sets: 2, repLow: 8, repHigh: 12, intro: "", why: "" }],
  },
  entries: { p: saetze() },
  currentIndex: 0,
  phase: "exercise",
  startedAt: beginn,
  backSafe: false,
  schemaVersion: 1,
});
const plus = { plus: 30, tage: 6 } as const;
function eintragen(st: ActiveSessionState, zeit: number) {
  const aktiv = { ...st, entries: { p: [warm(15), satz(50, 10, 2), satz(50, 9, 2)] } };
  return starteSatzpause(aktiv, "p", 2, 120, plus, zeit);
}

describe("Gemessene Pausen im Training", () => {
  it("übersteht Neuladen und ±15 s und speichert nur die bestätigte Zeit beim Folgesatz", async () => {
    frischerSpeicher();
    const st = starteSatzpause(start(), "p", 1, 120, plus, jetzt);
    assert.equal(st.rest?.total, 150);
    assert.equal(st.rest?.endsAt, jetzt + 150_000);
    await persistActiveState(st);
    const { laufend } = await ladeTrainingsstand();
    assert.deepEqual(laufend?.rest, st.rest);
    const rest = shiftRest(laufend!.rest!, -15, jetzt + 95_000);
    assert.equal(rest.anpassung, undefined);
    assert.equal(rest.total, 135);
    const ende = nachPause(pauseBestaetigt({ ...st, rest }, jetzt + 112_000), katalog);
    assert.equal(ende.entries.p[2].pauseDavorSek, undefined);
    await persistActiveState(ende);
    const folge = eintragen((await ladeTrainingsstand()).laufend!, jetzt + 145_000);
    assert.equal(folge.pauseGemessen, undefined);
    assert.equal(folge.entries.p[2].pauseDavorSek, 112);
    assert.equal(folge.entries.p[1].pauseDavorSek, undefined);
    assert.equal(folge.rest?.total, 120, "keine Verlängerung nach letztem Satz");
    const gespeichert = sanitizeSessions([einheit(1, [uebung(id, folge.entries.p)])]);
    assert.equal(gespeichert[0].exercises[0].sets[2].pauseDavorSek, 112);
  });

  it("erfindet bei Wegspringen, Unterbrechung, Nachtragen und fehlender Bestätigung keine Dauer", () => {
    const st = starteSatzpause(start(), "p", 1, 120, undefined, jetzt);
    const bestaetigt = pauseBestaetigt(st, jetzt + 123_000);
    for (const offen of [
      st,
      ohnePausenmessung(bestaetigt),
      ohnePausenmessung(st),
      pauseBestaetigt(st, jetzt + 330_000),
      pauseBestaetigt(st, jetzt - 1000),
    ]) {
      assert.equal(eintragen(offen, jetzt + 150_000).entries.p[2].pauseDavorSek, undefined);
    }
    for (const ms of [125_000, 260_000]) {
      assert.equal(eintragen(bestaetigt, jetzt + ms).entries.p[2].pauseDavorSek, undefined);
    }
  });

  it("wertet Supersätze und Aufwärmsätze nicht als reguläre Satzpausen", () => {
    const st = start();
    assert.equal(starteSatzpause(st, "p", 0, 90, plus, jetzt).rest?.beginn, undefined);
    st.session.supersatz = ["p", "q"];
    const wechsel = starteSatzpause(st, "p", 1, 15, plus, jetzt);
    assert.equal(wechsel.rest?.total, 15);
    assert.equal(pauseBestaetigt(wechsel, jetzt + 15_000).pauseGemessen, undefined);
  });
});

const messung = (tage: number, sek: number, danach: number) =>
  einheit(
    tage,
    [
      {
        ...uebung(id, [warm(25), satz(50, 10, 2), { ...satz(50, danach, 2), pauseDavorSek: sek }]),
        modell: "lf:ss-cp",
      },
    ],
    { ortId: studio.id },
  );
const daten = (lang = 150) =>
  [1, 2, 3, 4, 5, 6].map((i) => (i % 2 ? messung(i * 4, 120, 8) : messung(i * 4, lang, 10)));
const empfehlung = (log: LoggedSession[]) =>
  lernePause(log, ex(id), studio, undefined, saetze(), 1, jetzt);

describe("Persönliche Pausen", () => {
  it("vergleicht mindestens sechs Trainingstage und schlägt vorsichtig höchstens 30 s mehr vor", () => {
    assert.deepEqual(empfehlung(daten()), plus);
    assert.deepEqual(empfehlung(daten(137).reverse()), { plus: 15, tage: 6 });
    assert.deepEqual(empfehlung(daten(180)), plus);
    assert.equal(empfehlung(daten().slice(1)), undefined);
    assert.equal(empfehlung(Array(3).fill(daten().slice(0, 4)).flat()), undefined);
  });

  it("trennt Trainingsorte, Modelle, Ausführung, Satzposition und Last", () => {
    assert.equal(eindeutigesModell(ex(id), studio.equip), "lf:ss-cp");
    assert.equal(eindeutigesModell(ex("hip_adduction"), studio.equip), undefined);
    assert.equal(
      lernePause(daten(), ex(id), { ...studio, equip: [] }, undefined, saetze(), 1),
      undefined,
    );
    const andererSatz = [satz(50, 10, 2), ...saetze()];
    assert.equal(lernePause(daten(), ex(id), studio, undefined, andererSatz, 2), undefined);
    const fälle: Array<(s: LoggedSession) => void> = [
      (s) => {
        s.ortId = "zwei";
      },
      (s) => {
        s.exercises[0].modell = "lf:ss-cpx";
      },
      (s) => {
        delete s.exercises[0].modell;
      },
      (s) => {
        s.exercises[0].note = "Anderer Griff";
      },
      (s) => {
        s.exercises[0].id = "dual_axis_press";
      },
      (s) => {
        s.exercises[0].sets[2].weight = "55";
      },
      (s) => {
        s.exercises[0].sets[1].weight = s.exercises[0].sets[2].weight = "52.5";
      },
    ];
    for (const aendere of fälle) {
      const log = daten();
      aendere(log[0]);
      assert.equal(empfehlung(log), undefined);
    }
  });

  it("filtert unvollständige, alte und nicht vergleichbare Angaben und besondere Belastungen", () => {
    const fälle: Array<(s: LoggedSession) => void> = [
      (s) => {
        delete s.exercises[0].sets[2].pauseDavorSek;
      },
      (s) => {
        s.exercises[0].sets[2].pauseDavorSek = 281;
      },
      (s) => {
        delete s.exercises[0].sets[1].rir;
      },
      (s) => {
        s.exercises[0].sets[2].rir = 0;
      },
      (s) => {
        s.readiness = { back: 1, energy: 1, sleep: 2, score: 0.15 };
      },
      (s) => {
        s.isExam = true;
      },
      (s) => {
        s.isDeload = true;
      },
      (s) => {
        s.isBackReset = true;
      },
      (s) => {
        s.backTraffic = "red";
      },
      (s) => {
        s.date = messung(121, 120, 10).date;
      },
      (s) => {
        s.date = messung(-2, 120, 10).date;
      },
    ];
    for (const aendere of fälle) {
      const log = daten();
      aendere(log[0]);
      assert.equal(empfehlung(log), undefined);
    }
  });

  it("keine Verlängerung bei gleichem Ergebnis, weniger Reserve oder rein zeitlichem Trend", () => {
    const tagesform = daten();
    for (const s of tagesform) {
      s.readiness = {
        sleep: 3, back: 3, energy: 2,
        score: s.exercises[0].sets[2].pauseDavorSek === 150 ? 0.9 : 0.6,
      };
    }
    assert.equal(empfehlung(tagesform), undefined, "Lange Pausen nur an guten Tagen");
    const log = daten();
    for (const s of log) s.exercises[0].sets[2].reps = "9";
    assert.equal(empfehlung(log), undefined);
    const schwerer = daten();
    for (const s of schwerer)
      if (s.exercises[0].sets[2].pauseDavorSek === 150) s.exercises[0].sets[2].rir = 1;
    assert.equal(empfehlung(schwerer), undefined);
    const trend = [1, 2, 3, 4, 5, 6].map((i) =>
      i <= 3 ? messung(i * 3, 150, 10) : messung(i * 3, 120, 8),
    );
    assert.equal(empfehlung(trend), undefined);
  });
});
