/* Einmalige Ausnahme beim Tausch mit der aktiven Muskelschonung.
 * Läuft isoliert mit eigenen Testdaten. PW_SCHONTAUSCH_BASE für einen bestehenden Server. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { starteServer } from "./lib/testdaten.mjs";

const { LIB, STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);

const { ortSignatur } = require("../lib/orte.ts", import.meta.url);
const extern = process.env.PW_SCHONTAUSCH_BASE;
const beine = LIB.find(e => e.id === "leg_press");
const brust = LIB.find(e => e.id === "chest_press_machine");
const erholungHeute = { tag: "2026-03-19", wahl: { chest: "schonen" } };
const ort = {
  id: "gym_studio", name: "Teststudio", equip,
  nurGeraete: true, nurLifeFitness: true, studioHanteln: true,
};
const settings = {
  onboarded: true, benchMigrated: true, themeMigratedM72: true, theme: "light",
  splash: "aus", autoregOn: false, aiPlanning: false, coachLive: false, voiceCues: false,
  timeBudgetMin: 45, orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id,
  studioHanteln: true, erholungHeute,
};
const zeit = new Date("2026-03-19T13:00:00Z");
const today = {
  id: "test-schonungstausch", date: "2026-03-19", source: "manuell", edited: true, variant: "normal",
  schemaVersion: 1, name: "Studio", focus: "Training", briefing: "", createdAt: zeit.toISOString(),
  ort: { id: ort.id, name: ort.name, sig: ortSignatur(ort) },
  items: [beine.id, "cable_row"].map((exerciseId, i) => ({
    id: "m" + i, exerciseId, sets: 2, repLow: 8, repHigh: 12, why: "", intro: "",
  })),
};
const active = {
  session: today, currentIndex: 0, phase: "exercise", startedAt: zeit.toISOString(),
  backSafe: false, schemaVersion: 1,
  entries: Object.fromEntries(["80", "30"].map((weight, i) => [
    "m" + i, [{ weight, reps: "" }, { weight, reps: "" }],
  ])),
};

const { server, base } = extern ? { base: new URL(extern).origin } : await starteServer(spawn, 3373);
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium",
  });
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true,
    locale: "de-DE", timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", (ws) => ws.close());
  await ctx.route("**/*", async (route) => {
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
  pg.on("pageerror", (e) => fehler.push(e.message));
  pg.setDefaultTimeout(15000);
  await pg.clock.setFixedTime(zeit);
  const lesen = (key) => pg.evaluate((k) => JSON.parse(localStorage.getItem("wilhelm-training-" + k)), key);
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const stage = pg.getByTestId("stage-order");
  const kopf = (name) => stage.getByRole("heading", { name, exact: true }).waitFor();
  const picker = pg.getByRole("dialog", { name: "Übung wählen", exact: true });

  const hinweis = pg.getByRole("dialog", { name: "Trotz Schonung tauschen?", exact: true });
  const uebernehmen = button(hinweis, "Trotzdem tauschen");
  await pg.goto(base + "/workout");
  await kopf(beine.name);
  await pg.evaluate(() => document.fonts.ready.then(() => undefined));
  const vorher = await lesen("active");
  const oeffnen = async () => {
    await button(stage, beine.name + " tauschen").tap();
    await picker.waitFor();
    assert.equal(await button(picker, "Mein Studio").getAttribute("aria-pressed"), "true");
    await picker.getByLabel("Übung oder Gerät suchen", { exact: true }).fill("011");
    await picker.getByText("0 Treffer", { exact: true }).waitFor();
    await button(picker, "Alle").tap();
    await picker.getByText("1 Treffer", { exact: true }).waitFor();
    const treffer = picker.getByRole("button").filter({ hasText: brust.name });
    await treffer.getByText("Heute geschont · Brust", { exact: true }).waitFor();
    assert.equal(await picker.getByTestId("atlas-alternativen").count(), 0);
    await treffer.tap();
    await hinweis.waitFor();
    await uebernehmen.waitFor();
    assert.ok(await hinweis.evaluate(el => el.scrollWidth <= el.clientWidth));
    return treffer;
  };
  const vorherPruefen = async () => {
    const stand = await lesen("active");
    assert.deepEqual(stand.session.items, vorher.session.items);
    assert.deepEqual(stand.entries, vorher.entries);
    assert.deepEqual((await lesen("settings")).erholungHeute, erholungHeute);
  };
  const treffer = await oeffnen();
  await pg.screenshot({ path: "/tmp/atlas-schonung.png", animations: "disabled" });
  await button(hinweis, "Abbrechen").tap();
  await hinweis.waitFor({ state: "hidden" });
  await vorherPruefen();
  console.log("OK   Geschonte Brust nur unter Alle, Abbrechen erhält Plan, Sätze und Schonung");

  const pruefen = async () => {
    await kopf(brust.name);
    const stand = await lesen("active");
    for (const plan of [stand.session, await lesen("today")]) {
      assert.equal(plan.items[0].exerciseId, brust.id);
      assert.deepEqual(plan.items[0].trotzSchonung, { id: brust.id, muskeln: ["chest"] });
      assert.deepEqual(plan.items[1], vorher.session.items[1]);
    }
    assert.deepEqual(stand.entries.m1, vorher.entries.m1);
    assert.deepEqual((await lesen("settings")).erholungHeute, erholungHeute);
  };
  await treffer.tap();
  await uebernehmen.tap();
  await pruefen();
  await button(pg, "Rückgängig").tap();
  await kopf(beine.name);
  await vorherPruefen();
  console.log("OK   Manuelle Ausnahme lässt sich mit allen Vorbelegungen zurücknehmen");

  await oeffnen();
  await uebernehmen.tap();
  await pruefen();
  await pg.reload();
  await pruefen();
  assert.deepEqual(fehler, []);
  console.log("OK   Nach Reload bleibt die Ausnahme auf die eine Übung begrenzt");
  await ctx.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
