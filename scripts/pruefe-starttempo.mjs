/**
 * Startweg Heute → Check-in mit einer vordefinierten Studio-Einheit.
 * Ein frisches Profil, lokale Requests, kein HTTP-Cache oder Service Worker.
 * Die Zahl der erst beim Tippen geladenen Dateien ist auch auf einem
 * geteilten Rechner vergleichbar. Die Zeiten sind nur Anhaltspunkte.
 *
 * PW_CHROMIUM=/usr/bin/chromium node scripts/pruefe-starttempo.mjs
 */
import { spawn } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { starteServer, SETTINGS } from "./lib/testdaten.mjs";

const manifest = JSON.parse(readFileSync(".next/app-build-manifest.json", "utf8")).pages;
const heuteJS = manifest["/page"].filter(f => f.endsWith(".js") && !manifest["/layout"].includes(f));
const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp", "lf:ss-rw", "lf:ss-lp"],
  nurGeraete: true, nurLifeFitness: true, studioHanteln: false,
};
const settings = {
  ...SETTINGS("light"), aiPlanning: false, coachLive: false, voiceCues: false,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id,
};
const today = {
  id: "starttempo", date: "2026-03-19", source: "manuell", edited: true,
  variant: "normal", schemaVersion: 1, name: "Training im Studio", focus: "Kraft",
  briefing: "", createdAt: "2026-03-19T13:00:00Z",
  items: ["chest_press_machine", "row_machine", "leg_press"].map((exerciseId, i) => ({
    id: "i" + i, exerciseId, sets: 3, repLow: 8, repHigh: 12, why: "", intro: "",
  })),
};
const { server, base } = await starteServer(spawn, 3324);
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true,
    reducedMotion: "reduce", serviceWorkers: "block", timezoneId: "Europe/Berlin",
  });
  const requests = [];
  let getippt = false;
  await ctx.route("**/*", route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== base || req.method() !== "GET" || url.pathname.startsWith("/api/"))
      return route.abort();
    if (url.pathname === "/workout" || url.pathname.endsWith(".js")) {
      requests.push({ pfad: url.pathname, getippt });
    }
    return route.continue();
  });
  await ctx.addInitScript(daten => {
    if (!localStorage.getItem("wilhelm-training-settings")) {
      for (const [k,v] of Object.entries(daten))
        localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
    }
  }, { equip: ort.equip, gyms: [ort], settings, today });
  const seite = await ctx.newPage();
  const fehler = [];
  seite.on("pageerror", e => fehler.push(e.message));
  seite.setDefaultTimeout(25000);
  await seite.clock.setFixedTime(new Date("2026-03-19T13:00:00Z"));
  await seite.goto(base + "/");
  const knopf = seite.getByTestId("start");
  await knopf.waitFor();
  await seite.waitForLoadState("networkidle");
  await seite.waitForTimeout(1200);
  await seite.waitForLoadState("networkidle");
  assert.equal(await seite.evaluate(() => localStorage.getItem("wilhelm-training-active")), null);
  // Die Außenmessung enthält auch Playwrights Warten auf einen stabilen
  // Button und dessen Polling. Zusätzlich direkt im Browser messen, vom
  // Klick an bis zum ersten Frame mit der Schaltfläche für den Check-in.
  const startHoehePx = await knopf.evaluate(el => {
    el.addEventListener("click", () => {
      performance.mark("start-klick");
      const pruefeFrame = () => {
        const weiter = [...document.querySelectorAll("button")].find(b => b.textContent.trim() === "Überspringen");
        if (weiter?.checkVisibility()) performance.measure("start-check-in", "start-klick");
        else requestAnimationFrame(pruefeFrame);
      };
      requestAnimationFrame(pruefeFrame);
    }, { once: true, capture: true });
    return Math.round(el.getBoundingClientRect().height);
  });
  getippt = true;
  const start = performance.now();
  await knopf.tap();
  await seite.getByText("Überspringen").first().waitFor();
  const seitTipp = Math.round(performance.now()-start);
  assert.equal(new URL(seite.url()).pathname, "/workout");
  const klickBisCheckInFrameMs = await seite.evaluate(() => new Promise(resolve => {
    requestAnimationFrame(() => {
      const messung = performance.getEntriesByName("start-check-in")[0];
      resolve(messung ? Math.round(messung.duration) : null);
    });
  }));
  assert.deepEqual(fehler, []);
  const nachTipp = requests.filter(r => r.getippt);
  console.log(JSON.stringify({
    heuteJSohneLayoutBytes: heuteJS.reduce((n,f) => n + statSync(".next/" + f).size, 0),
    workoutVorTipp: requests.filter(r => !r.getippt && r.pfad === "/workout").length,
    workoutNachTipp: nachTipp.filter(r => r.pfad === "/workout").length,
    jsDateienNachTipp: nachTipp.filter(r => r.pfad.endsWith(".js")).length,
    startHoehePx,
    klickBisCheckInFrameMs,
    bisCheckInMs: seitTipp,
  }));
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
