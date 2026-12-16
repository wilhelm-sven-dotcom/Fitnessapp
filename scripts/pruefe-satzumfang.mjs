/** Persönlicher Vorschlag am Gerät. Nur synthetische Daten im temporären
 * Browserprofil. Keine KI-, Konto- oder sonstigen externen Anfragen. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { S, starteServer } from "./lib/testdaten.mjs";

const { server, base } = await starteServer(spawn, 3336);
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
const today = {
  id: "satzumfang", date: "2026-03-19", source: "atlas", variant: "normal", schemaVersion: 1,
  name: "Studio", focus: "Kraft", briefing: "", createdAt: new Date(jetzt - 180000).toISOString(),
  items: [{ id: "p", exerciseId, sets: 3, repLow: 8, repHigh: 12, why: "", intro: "" }],
};
function daten(live) {
  const offen = () => ({ weight: "50", reps: "" });
  const aufwaermen = [15, 30].map(kg => ({ weight: String(kg), reps: "5", warmup: true }));
  const saetze = live ? [S(50, 10), S(50, 6, 0), offen()] : [offen(), offen(), offen()];
  const active = {
    session: today, phase: "exercise", schemaVersion: 1, currentIndex: 0,
    startedAt: today.createdAt, backSafe: false, entries: { p: [...aufwaermen, ...saetze] },
  };
  const log = [12, 8, 4].map(tage => ({
    date: new Date(jetzt - tage * 86400000).toISOString(),
    dayKey: "today", dayName: "Training", focus: "Kraft", ortId: ort.id, ort: ort.name,
    exercises: [{
      id: exerciseId, name: "Brustpresse", modell: ort.equip[0], unit: "Wdh",
      sets: [S(50, 10), S(50, 9, 1), S(50, live ? 8 : 6, 0)],
    }],
  }));
  return { equip: ort.equip, settings, log, gyms: [ort], today, active };
}

const button = (el, name) => el.getByRole("button", { name, exact: true });
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  for (const live of [false, true]) {
    const start = daten(live);
    const ctx = await browser.newContext({
      viewport: live ? { width: 375, height: 667 } : { width: 320, height: 568 }, isMobile: true, hasTouch: true,
      locale: "de-DE", timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
    });
    await ctx.routeWebSocket("**/*", ws => ws.close());
    await ctx.route("**/*", async route => {
      const req = route.request();
      const ziel = new URL(req.url());
      if (ziel.origin !== base || !["GET", "HEAD"].includes(req.method()) ||
          ziel.pathname.startsWith("/api/")) return route.abort();
      const headers = await req.allHeaders();
      delete headers.cookie;
      delete headers.authorization;
      return route.continue({ headers });
    });
    await ctx.addInitScript(({ base, start }) => {
      if (window !== window.top || location.origin !== base || localStorage.getItem("wilhelm-training-settings"))
        return;
      for (const [k,v] of Object.entries(start)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
    }, { base, start });
    const pg = await ctx.newPage();
    const fehler = [];
    pg.on("pageerror", e => fehler.push(e.message));
    pg.setDefaultTimeout(8500);
    await pg.clock.setFixedTime(new Date(jetzt));
    const stand = () => pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")));
    const stage = pg.getByTestId("stage-order");
    const vorschlag = button(pg, "ATLAS · Brust anpassen?");
    const sheet = pg.getByRole("dialog", { name: "Restliches Training", exact: true });
    const oeffnen = async () => {
      await vorschlag.tap();
      await sheet.getByText(live ? /Satz 2.*6 Wdh.*keine Reserve/ : /Satz 3 unter 8 Wdh/).waitFor();
      assert.match(await sheet.innerText(), /3 vergleichbaren Tagen/);
      assert.doesNotMatch(await sheet.innerText(), /deiner Ergänzung|Zeitdruck|Zeitbudget/i);
      assert.deepEqual((await stand()).entries, start.active.entries);
      assert.ok(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Dialog ohne horizontales Scrollen");
    };
    await pg.goto(base + "/workout");
    await oeffnen();
    if (live) {
      await button(sheet, "Einen Satz weniger").tap();
      await button(pg, "Rückgängig").waitFor();
      assert.deepEqual((await stand()).entries.p, start.active.entries.p.slice(0, -1));
      await button(pg, "Rückgängig").tap({ timeout: 4000 });
      await vorschlag.waitFor();
      assert.deepEqual((await stand()).session.items, today.items);
      await oeffnen();
      console.log("OK   Rückgängig stellt den offenen Satz und den persönlichen Vorschlag wieder her");
    }
    await button(sheet, live ? "Einen Satz weniger" : "So lassen").tap();
    await sheet.waitFor({ state: "hidden" });
    await vorschlag.waitFor({ state: "hidden" });
    await pg.reload();
    await stage.waitFor();
    assert.equal(await vorschlag.count(), 0);
    const plan = await stand();
    assert.equal(plan.session.items[0].sets, live ? 2 : 3);
    assert.deepEqual(plan.entries.p, live ? start.active.entries.p.slice(0, -1) : start.active.entries.p);
    assert.equal(plan.belastungGeprueft?.length, 1);
    console.log("OK   " + (live ? "Kürzung" : "Ablehnung") + " übersteht Neuladen und erhält sämtliche Warmups und Einträge");
    if (live) {
      await button(stage, "Einen Satz hinzufügen").tap();
      await stage.locator(".set-active").waitFor();
      assert.deepEqual((await stand()).entries.p, start.active.entries.p);
      assert.equal(await vorschlag.count(), 0);
      console.log("OK   Ein bewusst hinzugefügter Satz bleibt ohne erneute Nachfrage möglich");
    }
    assert.deepEqual(fehler, []);
    await ctx.close();
  }
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
