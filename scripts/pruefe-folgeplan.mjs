/** Zusatzsatz, freiwillige Anpassung des restlichen Trainings und Rücknahme
 * auf dem Handy, ausschließlich im flüchtigen lokalen Browserprofil. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { S, starteServer } from "./lib/testdaten.mjs";

const { STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const { server, base } = await starteServer(spawn, 3327);
const url = new URL(base);
const ort = {
  id: "gym_studio", name: "Studio", equip,
  nurGeraete: true, nurLifeFitness: true, lifeFitnessWeightStep: 2.5, studioHanteln: true,
};
const settings = {
  onboarded: true, theme: "light", splash: "aus", benchMigrated: true, themeMigratedM72: true,
  activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: true, orteM1: true, geraeteM1: true,
  aiPlanning: false, coachLive: false, voiceCues: false, autoregOn: false,
};
const today = {
  id: "folgeplan", date: "2026-03-19", source: "manuell", edited: true,
  variant: "normal", schemaVersion: 1, name: "Studio", focus: "Kraft",
  briefing: "", createdAt: "2026-03-19T12:50:00.000Z",
  items: [
    { id: "p", exerciseId: "chest_press_machine", sets: 3, repLow: 8, repHigh: 12, why: "", intro: "" },
    { id: "b", exerciseId: "pec_deck", sets: 3, repLow: 10, repHigh: 15, why: "", intro: "" },
  ],
};
const active = {
  session: today, phase: "exercise", schemaVersion: 1, currentIndex: 0,
  startedAt: today.createdAt, backSafe: false,
  entries: {
    p: [S(50, 11), S(50, 10), S(50, 9)],
    b: Array.from({ length: 3 }, () => ({ weight: "35", reps: "" })),
  },
};
const button = (el, name) => el.getByRole("button", { name, exact: true });

let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  for (const kuerzen of [false, true]) {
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
    }, { origin: url.origin, daten: { equip: ort.equip, settings, gyms: [ort], today, active } });
    const pg = await ctx.newPage();
    const fehler = [];
    pg.on("pageerror", e => fehler.push(e.message));
    pg.setDefaultTimeout(7500);
    await pg.clock.setFixedTime(new Date("2026-03-19T13:00:00Z"));
    const lies = () => pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")));
    const stage = pg.getByTestId("stage-order");
    const vorschlag = button(pg, "ATLAS · Brust anpassen?");
    const feld = stage.locator(".set-active").getByLabel("Wiederholungen", { exact: true });
    const pause = pg.getByRole("region", { name: "Satzpause" });
    await pg.goto(base + "/workout");
    if (kuerzen) {
      await button(stage, "Einen Satz hinzufügen").tap();
      await button(pg, "Rückgängig").tap();
      assert.deepEqual((await lies()).session.items, active.session.items);
      assert.deepEqual((await lies()).entries, active.entries);
      assert.equal(await vorschlag.count(), 0);
    }
    await button(stage, "Einen Satz hinzufügen").tap();
    await vorschlag.tap();
    const sheet = pg.getByRole("dialog");
    await sheet.getByText(/Butterfly.*von 3 auf 2/).waitFor();
    assert.deepEqual((await lies()).session.items.map(it => it.sets), [4, 3]);
    const wahl = kuerzen ? "Einen Satz weniger" : "So lassen";
    await button(sheet, wahl).tap();
    await sheet.waitFor({ state: "hidden" });
    await pg.reload();
    await feld.waitFor();
    assert.equal(await vorschlag.count(), 0);
    const plan = await lies();
    assert.deepEqual(plan.session.items.map(it => it.sets), [4, kuerzen ? 2 : 3]);
    assert.deepEqual(plan.entries.p.slice(0, 3), active.entries.p);
    assert.deepEqual(plan.entries.b, active.entries.b.slice(0, kuerzen ? 2 : 3));
    console.log("OK   " + wahl + " bleibt nach dem Neuladen erhalten, Zusatzsatz bleibt offen");

    if (kuerzen) {
      await feld.fill("8");
      await feld.press("Enter");
      await button(pause, "2").tap();
      const vorher = await lies();
      assert.equal(vorher.entries.p[3].reps, "8");
      assert.equal(vorher.entries.p[3].rir, 2);
      assert.equal(vorher.rest.setIdx, 3);
      await button(pause, "Letzten Satz rückgängig machen").tap();
      await feld.waitFor();
      const offen = await lies();
      assert.ok(!offen.rest);
      assert.deepEqual(offen.entries, plan.entries);
      await button(pg, "Wiederherstellen").tap({ timeout: 4000 });
      await pause.waitFor();
      const wieder = await lies();
      assert.deepEqual(wieder.entries, vorher.entries);
      assert.deepEqual(wieder.rest, vorher.rest);
      assert.deepEqual(wieder.session, vorher.session);
      console.log("OK   Letzten Satz zurückgenommen und mit Reserve und laufender Pause wiederhergestellt");
    }
    assert.deepEqual(fehler, []);
    await ctx.close();
  }
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
