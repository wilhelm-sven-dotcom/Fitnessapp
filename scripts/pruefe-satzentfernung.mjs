/**
 * Offene Arbeitssätze im Training und in der Pause kürzen. PW_KUERZEN_BASE
 * lädt nur öffentliche Dateien der App. PW_KUERZEN_BILDER=1 speichert
 * /tmp/atlas-kuerzen.png und /tmp/atlas-kuerzen-pause.png.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { starteServer } from "./lib/testdaten.mjs";

const { STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const extern = process.env.PW_KUERZEN_BASE;
const { server, base } = extern ? { base: new URL(extern).origin } : await starteServer(spawn, 3364);
const ort = {
  id: "gym_studio", name: "Teststudio", equip, nurGeraete: true, nurLifeFitness: true, studioHanteln: true,
};
const settings = {
  onboarded: true, benchMigrated: true, themeMigratedM72: true, theme: "light", splash: "aus",
  autoregOn: false, aiPlanning: false, coachLive: false, voiceCues: false, timeBudgetMin: 45,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: true,
};
const zeit = new Date("2026-03-19T13:00:00Z");
const beginn = new Date(zeit.getTime() - 10 * 60_000).toISOString();
const today = {
  id: "saetze-kuerzen", date: "2026-03-19", source: "manuell", edited: true, variant: "normal",
  schemaVersion: 1, name: "Studio", focus: "Training", briefing: "", createdAt: beginn,
  items: [
    { id: "m0", exerciseId: "chest_press_machine", sets: 4, repLow: 8, repHigh: 12, why: "", intro: "" },
    { id: "m1", exerciseId: "leg_press", sets: 1, repLow: 8, repHigh: 12, why: "", intro: "" },
  ],
};
const active = {
  session: today, currentIndex: 0, phase: "exercise", startedAt: beginn, backSafe: false, schemaVersion: 1,
  entries: {
    m0: [
      { warmup: true, weight: "20", reps: "5" },
      { weight: "42.5", reps: "11", rir: 3, erfasstAm: zeit.getTime() - 240_000 },
      { weight: "42.5", reps: "10", rir: 2, pauseDavorSek: 120, erfasstAm: zeit.getTime() - 120_000 },
      // Verschiedene Gewichte zeigen, welcher offene Satz entfernt wurde.
      { weight: "42.5", reps: "" },
      { weight: "45", reps: "" },
    ],
    m1: [{ weight: "80", reps: "" }],
  },
};

let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium",
  });
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 760 }, isMobile: true, hasTouch: true, locale: "de-DE",
    timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", ws => ws.close());
  await ctx.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== base || url.pathname.startsWith("/api/") || !["GET", "HEAD"].includes(req.method()))
      return route.abort();
    const headers = await req.allHeaders();
    delete headers.cookie;
    delete headers.authorization;
    return route.continue({ headers });
  });
  await ctx.addInitScript(({ origin, daten }) => {
    if (window !== window.top || location.origin !== origin || localStorage.getItem("wilhelm-training-settings"))
      return;
    for (const [k, v] of Object.entries(daten))
      localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { origin: base, daten: { settings, equip, gyms: [ort], today, active } });

  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  pg.setDefaultTimeout(20000);
  await pg.clock.setFixedTime(zeit);
  const lesen = key => pg.evaluate(k => JSON.parse(localStorage.getItem("wilhelm-training-" + k)), key);
  const stage = pg.getByTestId("stage-order");
  const pause = pg.getByRole("region", { name: "Satzpause" });
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const entfernen = el => button(el, "Einen Satz entfernen");
  const undo = button(pg, "Rückgängig");
  const bild = async (taste, name) => {
    await taste.waitFor();
    await taste.scrollIntoViewIfNeeded();
    assert.ok(await taste.evaluate(el => el.getBoundingClientRect().height >= 44 &&
      document.documentElement.scrollWidth <= innerWidth), "Taste ist groß genug und passt aufs Handy");
    if (process.env.PW_KUERZEN_BILDER)
      await pg.screenshot({ path: "/tmp/atlas-" + name + ".png", animations: "disabled" });
  };
  const pruefe = async (vorher, gekuerzt) => {
    const neu = await lesen("active");
    const [brust, bein] = vorher.session.items;
    const soll = [{ ...brust, sets: brust.sets - Number(gekuerzt) }, bein];
    assert.deepEqual(neu.session.items, soll);
    assert.deepEqual((await lesen("today")).items, soll);
    assert.deepEqual(neu.entries.m0, gekuerzt ? vorher.entries.m0.slice(0, -1) : vorher.entries.m0);
    assert.deepEqual(neu.entries.m1, vorher.entries.m1);
    assert.equal(neu.startedAt, vorher.startedAt);
    assert.equal(neu.currentIndex, vorher.currentIndex);
    assert.deepEqual(neu.rest, vorher.rest, "Die laufende Pause bleibt unverändert");
  };

  await pg.goto(base + "/workout");
  await stage.getByRole("heading", { name: /Brustpresse/ }).waitFor();
  await pg.evaluate(() => document.fonts.ready.then(() => undefined));
  await bild(entfernen(stage), "kuerzen");
  await entfernen(stage).tap();
  await undo.waitFor();
  await pruefe(active, true);
  await undo.tap();
  await undo.waitFor({ state: "hidden" });
  await pruefe(active, false);
  console.log("OK   Nur der letzte offene Satz entfällt. Rückgängig stellt Plan und Gewichte wieder her.");

  const wdh = stage.getByTestId("satz-aktiv").getByLabel("Wiederholungen", { exact: true });
  await wdh.fill("9");
  await wdh.press("Enter");
  await pause.waitFor();
  await button(pause, "2").tap();
  const vorher = await lesen("active");
  assert.equal(vorher.entries.m0[3].reps, "9");
  assert.equal(vorher.entries.m0[3].rir, 2);
  assert.equal(vorher.rest.setIdx, 3);
  await pg.clock.setFixedTime(new Date(zeit.getTime() + 7000));
  await bild(entfernen(pause), "kuerzen-pause");
  await entfernen(pause).tap();
  await button(pause, "Einen Satz hinzufügen").waitFor();
  await pruefe(vorher, true);
  assert.equal(await entfernen(pg).count(), 0);
  console.log("OK   In der Pause entfällt nur Satz 4. Die Uhr läuft für Satz 3 weiter.");

  await pg.reload();
  await pause.waitFor();
  await pruefe(vorher, true);
  await button(pause, "Pause beenden").tap();
  await pause.waitFor({ state: "hidden" });
  await button(stage, "Einen Satz hinzufügen").waitFor();
  assert.equal(await entfernen(pg).count(), 0);
  await button(stage, /Nächste Übung.*Beinpresse/).tap();
  await stage.getByRole("heading", { name: /Beinpresse/ }).waitFor();
  assert.equal(await entfernen(pg).count(), 0, "Ein einzelner Satz bleibt erhalten");
  assert.deepEqual(fehler, []);
  console.log("OK   Nach Neuladen bleiben Aufwärmsatz, alle erledigten Sätze und die nächste Übung erhalten.");
  await ctx.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
