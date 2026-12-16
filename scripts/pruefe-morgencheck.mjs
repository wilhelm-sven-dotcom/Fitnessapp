/** Morgencheck mit sieben synthetischen Einheiten an sechs Tagen.
 * Optional PW_MORGEN_BILD=/tmp/morgen.png für die Frage vor der ersten Antwort. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { S, SETTINGS, starteServer } from "./lib/testdaten.mjs";

const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp", "lf:ss-lp", "lf:ss-be"],
  nurGeraete: true, nurLifeFitness: true, studioHanteln: false,
};
const settings = {
  ...SETTINGS("light"), aiPlanning: false, coachLive: false, voiceCues: false, autoregOn: false,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: false,
};
const today = {
  id: "morgen", date: "2026-03-19", source: "manuell", edited: true,
  variant: "normal", schemaVersion: 1, name: "Training im Studio", focus: "Kraft",
  briefing: "", createdAt: "2026-03-19T07:30:00Z",
  items: ["chest_press_machine", "seated_back_extension"].map((exerciseId, i) => ({
    id: "satz" + i, exerciseId, sets: 2, repLow: 8, repHigh: 12, why: "", intro: "",
  })),
};
const datum = (tag, stunde = 10) => new Date(Date.UTC(2026, 2, tag, stunde)).toISOString();
const log = [2, 5, 8, 11, 14, 18, 18].map((tag, i) => {
  const beine = [5, 11, 18].includes(tag);
  return {
    date: datum(tag, i === 6 ? 18 : 10), dayKey: "today", dayName: "Training", focus: "Kraft",
    ortId: ort.id, ort: ort.name, backTraffic: "green",
    ...(tag === 18 ? {} : {
      rueckenDanach: { tag: datum(tag + 1).slice(0, 10), wert: tag === 11 ? "yellow" : "green" },
    }),
    exercises: [{
      id: beine ? "leg_press" : "chest_press_machine", name: beine ? "Beinpresse" : "Brustpresse",
      modell: beine ? "lf:ss-lp" : "lf:ss-cp", unit: "Wdh", sets: [S(beine ? 80 : 35, 10)],
    }],
  };
});
const antwort = wert => log.map((s, i) => i < 5 ? s : {
  ...s, rueckenDanach: { tag: today.date, wert },
});
const { server, base } = await starteServer(spawn, 3337);
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2,
    locale: "de-DE", timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", ws => ws.close());
  await ctx.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    return url.origin === base && !url.pathname.startsWith("/api/") && ["HEAD", "GET"].includes(req.method())
      ? route.continue() : route.abort();
  });
  await ctx.addInitScript(({ base, daten }) => {
    if (window !== window.top || location.origin !== base || localStorage.getItem("wilhelm-training-settings"))
      return;
    for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { base, daten: { equip: ort.equip, settings, log, gyms: [ort], today } });
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  pg.setDefaultTimeout(15000);
  await pg.clock.setFixedTime(new Date("2026-03-19T08:00:00Z"));
  const lies = key => pg.evaluate(k => JSON.parse(localStorage.getItem("wilhelm-training-" + k)), key);
  const frage = pg.getByRole("region", { name: "Rücken am Folgetag" });
  const wahl = name => frage.getByRole("button", { name, exact: true });
  const ruecken = pg.locator('li[data-exercise-id="seated_back_extension"]');
  const brust = pg.locator('li[data-exercise-id="chest_press_machine"]');
  const schonung = pg.getByText("Rückenschonung nach deinem Morgencheck", { exact: true });
  await pg.goto(base + "/");
  await wahl("Gut").waitFor();
  await ruecken.waitFor();
  if (process.env.PW_MORGEN_BILD) {
    await pg.evaluate(() => document.fonts.ready.then(() => undefined));
    await pg.screenshot({ path: process.env.PW_MORGEN_BILD });
  }
  await wahl("Gut").tap();
  await frage.getByRole("heading", { name: "Rücken · Gut" }).waitFor();
  assert.deepEqual(await lies("log"), antwort("green"));
  assert.equal(await schonung.count(), 0);
  assert.ok(await ruecken.isVisible());
  console.log("OK   Eine positive Rückmeldung für beide Einheiten gestern, heutiger Plan bleibt vollständig");

  await pg.setViewportSize({ width: 320, height: 568 });
  await wahl("Ändern").tap();
  await wahl("Schmerzen").waitFor();
  assert.ok(await frage.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await wahl("Schmerzen").tap();
  await frage.getByRole("heading", { name: "Rücken · Schmerzen" }).waitFor();
  await schonung.waitFor();
  assert.deepEqual(await lies("log"), antwort("red"));
  await pg.reload();
  await frage.getByRole("heading", { name: "Rücken · Schmerzen" }).waitFor();
  await frage.getByText(/ATLAS schont heute deinen Rücken/).waitFor();
  await schonung.waitFor();
  await brust.waitFor();
  assert.equal(await ruecken.count(), 0);
  assert.ok(await frage.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  assert.deepEqual((await lies("today")).items, today.items);
  assert.deepEqual(await lies("log"), antwort("red"));
  console.log("OK   Änderung und Schonung bleiben nach Neuladen erhalten, Rückenstrecken entfällt nur für heute");

  await pg.goto(base + "/fortschritt");
  await pg.getByRole("heading", { name: "Rücken am Folgetag" }).waitFor();
  await pg.getByText(/2 von 6 erfassten Folgetagen Beschwerden/).waitFor();
  await pg.getByText(/2 von 3 Trainingstagen mit dieser Übung und nach 0 von 3 Tagen ohne sie/).waitFor();
  await pg.getByText(/Der Vergleich zeigt keine Ursache/).waitFor();
  assert.deepEqual(fehler, []);
  console.log("OK   Bilanz zählt Tage statt Einheiten und ordnet den Vergleich vorsichtig ein");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
