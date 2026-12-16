/** Lokaler Test auf einem schmalen Handy. Nur synthetische Sätze und Geräte.
 * PW_CHROMIUM=/usr/bin/chromium node scripts/pruefe-plateau-wechsel.mjs */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { starteServer, SETTINGS } from "./lib/testdaten.mjs";

const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp", "lf:ss-cpx", "lf:ss-lp"],
  nurGeraete: true, nurLifeFitness: true, studioHanteln: false,
};
const settings = {
  ...SETTINGS("light"), aiPlanning: false, coachLive: false, voiceCues: false,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id,
};
const log = [38, 31, 24, 17, 10, 3].map(alter => ({
  date: new Date(Date.UTC(2026, 2, 19 - alter, 10)).toISOString(), dayKey: "today",
  dayName: "Training", focus: "Kraft", ortId: ort.id, ort: ort.name,
  exercises: [{
    id: "chest_press_machine", name: "Brustpresse", unit: "Wdh", modell: "lf:ss-cp",
    sets: Array.from({ length: 3 }, () => ({ weight: "35", reps: "10", rir: 2 })),
  }],
}));
const today = {
  id: "wechsel", date: "2026-03-19", source: "manuell", edited: true,
  variant: "normal", schemaVersion: 1, name: "Training im Studio", focus: "Kraft",
  briefing: "", createdAt: "2026-03-19T13:00:00Z",
  items: ["chest_press_machine", "leg_press"].map((exerciseId, i) => ({
    id: "i" + i, exerciseId, sets: 3, repLow: 8, repHigh: 12, why: "", intro: "",
  })),
};
const { server, base } = await starteServer(spawn, 3335);
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    viewport: { width: 340, height: 680 }, hasTouch: true, isMobile: true,
    timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", ws => ws.close());
  await ctx.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    return url.origin === base && !url.pathname.startsWith("/api/") && ["HEAD", "GET"].includes(req.method())
      ? route.continue() : route.abort();
  });
  await ctx.addInitScript(({ base, daten }) => {
    if (location.origin !== base || localStorage.getItem("wilhelm-training-settings")) return;
    for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { base, daten: { equip: ort.equip, settings, log, gyms: [ort], today } });
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  pg.setDefaultTimeout(15000);
  await pg.clock.setFixedTime(new Date("2026-03-19T13:00:00Z"));
  const lesen = key => pg.evaluate(k => JSON.parse(localStorage.getItem("wilhelm-training-" + k)), key);
  const wechseln = pg.getByRole("button", { name: "Für heute tauschen", exact: true });
  const zurueck = pg.getByRole("button", { name: "Tausch rückgängig machen" });
  await pg.goto(base + "/");
  await wechseln.waitFor();
  assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  assert.deepEqual((await lesen("today")).items, today.items);
  await wechseln.tap();
  await zurueck.waitFor();
  const nachher = await lesen("today");
  assert.deepEqual(nachher.items.map(it => [it.id, it.exerciseId, it.sets]), [
    ["i0", "dual_axis_press", 3], ["i1", "leg_press", 3],
  ]);
  assert.equal(await lesen("active"), null);
  await zurueck.tap();
  await wechseln.waitFor();
  assert.deepEqual((await lesen("today")).items, today.items);
  await wechseln.tap();
  await zurueck.waitFor();
  await pg.reload();
  await pg.getByTestId("start").waitFor();
  assert.deepEqual((await lesen("today")).items, nachher.items);
  assert.deepEqual(await lesen("log"), log);
  assert.equal(await wechseln.count(), 0);
  assert.deepEqual(fehler, []);
  console.log("OK   Plateau-Tausch, Rücknahme, Neuladen und unveränderte Sätze");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
