/** Vergleich mit der eigenen Brustpresse. Nur öffentliche App-Dateien
 * abrufen, keine Anfragen an KI oder Synchronisierung durchlassen. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { S, starteServer } from "./lib/testdaten.mjs";

const extern = process.env.PW_VERGLEICH_BASE;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3325);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);
const jetzt = Date.parse("2026-03-19T13:00:00Z");
const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp"],
  nurGeraete: true, nurLifeFitness: true, lifeFitnessWeightStep: 2.5, studioHanteln: false,
};
const settings = {
  onboarded: true, theme: "light", splash: "aus", benchMigrated: true, themeMigratedM72: true,
  activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: false, orteM1: true, geraeteM1: true,
  aiPlanning: false, coachLive: false, voiceCues: false, autoregOn: false,
};
const exerciseId = "chest_press_machine";
const log = [15, 10, 5].map(tage => ({
  date: new Date(jetzt - tage * 86400000).toISOString(),
  dayKey: "today", dayName: "Training", focus: "Kraft", ortId: ort.id, ort: ort.name,
  exercises: [{
    id: exerciseId, name: "Brustpresse", modell: ort.equip[0], unit: "Wdh",
    sets: [S(50, 11, 2), S(50, 10, 1)],
  }],
}));
const today = {
  id: "test", date: "2026-03-19", source: "manuell", edited: true,
  variant: "normal", schemaVersion: 1, name: "Studio", focus: "Kraft",
  briefing: "", createdAt: new Date(jetzt - 180000).toISOString(),
  items: [{ id: "p", exerciseId, sets: 3, repLow: 8, repHigh: 12, why: "", intro: "" }],
};
const active = {
  session: today, phase: "exercise", schemaVersion: 1, currentIndex: 0,
  startedAt: today.createdAt, backSafe: false,
  entries: { p: [S(50, 11, 2), { weight: "50", reps: "" }, { weight: "50", reps: "" }] },
};

let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true,
    locale: "de-DE", timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", ws => ws.close());
  await ctx.route("**/*", async route => {
    const req = route.request();
    const ziel = new URL(req.url());
    if (ziel.origin !== url.origin || !["GET", "HEAD"].includes(req.method()) ||
        ziel.pathname.startsWith("/api/")) return route.abort();
    const headers = await req.allHeaders();
    delete headers.cookie;
    delete headers.authorization;
    return route.continue({ headers });
  });
  await ctx.addInitScript(({ origin, daten }) => {
    if (window !== window.top || location.origin !== origin || localStorage.getItem("wilhelm-training-settings"))
      return;
    for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { origin: url.origin, daten: { equip: ort.equip, settings, log, gyms: [ort], today, active } });
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  const stand = () => pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")));
  const pause = pg.getByRole("region", { name: "Satzpause" });
  const button = name => pause.getByRole("button", { name, exact: true });
  const gewicht = button(/Auf 47,5\s*kg/);
  const zeit = button(/\+30\s*s Pause/);
  const timer = pause.getByText("von 2:30", { exact: true });
  await pg.clock.setFixedTime(new Date(jetzt));
  await pg.goto(url.origin + "/workout");
  const feld = pg.locator(".set-active").getByLabel("Wiederholungen", { exact: true });
  await feld.fill("8");
  await feld.press("Enter");
  await pause.waitFor();
  assert.equal(await zeit.count(), 0, "Ohne Reserve keine belastbare Einschätzung");
  await button("1").tap();
  await pause.getByTestId("satzfeedback").getByText(/3 ähnlichen Tagen/).waitFor();
  for (const el of [gewicht, zeit]) {
    await el.waitFor();
    const box = await el.boundingBox();
    assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= 375.5 && box.y + box.height <= 667.5,
      "Vorschlag im sichtbaren Bereich " + JSON.stringify(box));
  }
  const vor = await stand();
  assert.equal(vor.rest.total, 120);
  assert.equal(vor.entries.p[2].weight, "50");
  if (process.env.PW_VERGLEICH_BILD) await pg.screenshot({ path: process.env.PW_VERGLEICH_BILD });
  await button("2").tap();
  await zeit.waitFor({ state: "hidden" });
  assert.equal(await gewicht.count(), 0);
  await button("1").tap();
  await gewicht.tap();
  const angepasst = await stand();
  assert.deepEqual(angepasst.entries.p.slice(0, 2), vor.entries.p.slice(0, 2));
  assert.deepEqual(angepasst.entries.p[2], { weight: "47.5", reps: "" });
  assert.deepEqual(angepasst.rest, vor.rest);
  assert.equal(await gewicht.count(), 0);
  console.log("OK   Persönlicher Satzvergleich bei RIR 1, Korrektur und getrennte Gewichtsübernahme");

  await pg.clock.setFixedTime(new Date(jetzt + 12000));
  await zeit.tap();
  await timer.waitFor();
  assert.equal(await zeit.count(), 0, "Kein doppelter Zuschlag");
  await pg.reload();
  await timer.waitFor();
  const neu = await stand();
  assert.deepEqual(neu.entries, angepasst.entries);
  assert.equal(neu.rest.endsAt, vor.rest.endsAt + 30000);
  assert.equal(await zeit.count(), 0);
  assert.deepEqual(fehler, []);
  console.log("OK   Genau 30 zusätzliche Sekunden ab bisherigem Pausenende, auch nach Neuladen");
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
