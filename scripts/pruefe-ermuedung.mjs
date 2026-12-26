/** Vorermüdung im laufenden Training prüfen. Lokale Daten, keine Synchronisation. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { starteServer } from "./lib/testdaten.mjs";

const { STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const extern = process.env.PW_ERMUEDUNG_BASE;
const bilder = process.env.PW_ERMUEDUNG_BILDER;
const { server, base } = extern ? { base: new URL(extern).origin } : await starteServer(spawn, 3347);
const ort = {
  id: "gym_studio",
  name: "Teststudio",
  equip,
  nurGeraete: true,
  nurLifeFitness: true,
  studioHanteln: true,
  lifeFitnessWeightStep: 2.5,
};
const settings = {
  onboarded: true,
  benchMigrated: true,
  themeMigratedM72: true,
  theme: "light",
  splash: "aus",
  autoregOn: false,
  aiPlanning: false,
  coachLive: false,
  timeBudgetMin: 45,
  orteM1: true,
  geraeteM1: true,
  activeGymId: ort.id,
  nurStudioId: ort.id,
  studioHanteln: true,
  voiceCues: false,
};
const zeit = new Date("2026-03-19T13:00:00Z");
const beginn = new Date(zeit.getTime() - 10 * 60_000).toISOString();
const today = {
  id: "test",
  date: "2026-03-19",
  source: "manuell",
  edited: true,
  variant: "normal",
  schemaVersion: 1,
  name: "Studio",
  focus: "Training",
  briefing: "",
  createdAt: beginn,
  items: ["chest_press_machine", "pec_deck", "leg_press"].map((exerciseId, i) => ({
    id: "m" + i,
    exerciseId,
    sets: i === 2 ? 1 : 2,
    repLow: 8,
    repHigh: 12,
    why: "",
    intro: "",
  })),
};
const active = {
  session: today,
  currentIndex: 1,
  phase: "exercise",
  startedAt: beginn,
  backSafe: false,
  schemaVersion: 1,
  entries: {
    m0: [
      { warmup: true, weight: "20", reps: "5" },
      { weight: "50", reps: "12", rir: 2, erfasstAm: zeit.getTime() - 300_000 },
      { weight: "50", reps: "8", rir: 1, pauseDavorSek: 120, erfasstAm: zeit.getTime() - 120_000 },
    ],
    m1: [
      { weight: "30", reps: "" },
      { weight: "30", reps: "" },
    ],
    m2: [{ weight: "80", reps: "" }],
  },
};
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium",
  });
  await pruefe({ width: 375, height: 667 });
  await pruefe({ width: 320, height: 568 });
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}

async function pruefe(viewport) {
  const ctx = await browser.newContext({
    viewport,
    isMobile: true,
    hasTouch: true,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    reducedMotion: "reduce",
    serviceWorkers: "block",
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
  await ctx.addInitScript(
    ({ origin, daten }) => {
      if (
        window !== window.top ||
        location.origin !== origin ||
        localStorage.getItem("wilhelm-training-settings")
      )
        return;
      for (const [k, v] of Object.entries(daten))
        localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
    },
    { origin: base, daten: { settings, equip, gyms: [ort], today, active } },
  );
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", (e) => fehler.push(e.message));
  pg.setDefaultTimeout(20000);
  await pg.clock.setFixedTime(zeit);
  const stand = () =>
    pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")));
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const stage = pg.getByTestId("stage-order");
  const kopf = (name) => stage.getByRole("heading", { name }).waitFor();
  const dialog = pg.getByRole("dialog", { name: "Satz 2 korrigieren" });
  const pause = pg.getByRole("region", { name: "Satzpause" });
  const hinweis = pg.getByTestId("atlas-vorermuedung");
  const senken = button(hinweis, /Auf\s*27,5\s*kg/i);
  const kg = stage.locator(".set-active").getByLabel("Gewicht in kg", { exact: true });
  const breite = viewport.width;
  const bild = async (phase) => {
    const path = bilder ? bilder + "-" + breite + "-" + phase + ".png"
      : breite === 375 && phase === "vor" ? process.env.PW_ERMUEDUNG_BILD || "/tmp/atlas-vor.png"
      : null;
    if (path) await pg.screenshot({ path, animations: "disabled" });
  };
  // Vor dem ersten Tippen prüfen, damit Playwright den Knopf nicht selbst ins Bild scrollt.
  const sichtbar = async (locator, taste = false) => {
    await locator.waitFor();
    assert.ok(await locator.evaluate((el, knopf) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      const hit = document.elementFromPoint(x + width / 2, y + height / 2);
      return (!knopf || (width >= 44 && height >= 44)) && x >= 0 && y >= 0 &&
        x + width <= innerWidth && y + height <= innerHeight && el.contains(hit) &&
        document.documentElement.scrollWidth <= innerWidth;
    }, taste), (taste ? "Gewichtstaste" : "Hinweis") + " ohne Scrollen erreichbar bei " + breite + " px");
  };

  await pg.goto(base + "/workout");
  await kopf(/Butterfly/);
  await pg.evaluate(() => document.fonts.ready.then(() => undefined));
  await hinweis.waitFor();
  await bild("vor");
  await sichtbar(hinweis);
  const text = await hinweis.innerText();
  assert.match(text, /\bBrust\b/i);
  assert.match(text, /Brustpresse/i);
  assert.match(text, /12.*8/s);
  await sichtbar(senken, true);
  if (breite === 375) {
    await hinweis.locator("summary").tap();
    await hinweis.getByText(/50 kg.*12.*8.*Wiederholungen/).waitFor();
    await bild("details");
    await hinweis.locator("summary").tap();
  }
  assert.equal(await kg.inputValue(), "30");
  const vorher = (await stand()).entries;
  const angepasst = { ...vorher, m1: vorher.m1.map((s) => ({ ...s, weight: "27.5" })) };
  const uebernehmen = async () => {
    await senken.tap();
    await button(pg, "Rückgängig").waitFor();
    assert.equal(await kg.inputValue(), "27.5");
    assert.deepEqual((await stand()).entries, angepasst);
  };
  await uebernehmen();
  await bild("uebernommen");
  await button(pg, "Rückgängig").tap();
  await senken.waitFor();
  assert.equal(await kg.inputValue(), "30");
  assert.deepEqual((await stand()).entries, vorher);
  console.log("OK  ", breite, "px · Brustpresse erklärt den Rückgang, beide offenen Sätze angepasst und zurückgesetzt");

  if (breite === 375) {
    await uebernehmen();
    await pg.reload();
    await kopf(/Butterfly/);
    assert.deepEqual((await stand()).entries, angepasst);
    assert.equal(await kg.inputValue(), "27.5");
    const feld = stage.locator(".set-active").getByLabel("Wiederholungen", { exact: true });
    await feld.fill("7");
    await feld.press("Enter");
    await pause.waitFor();
    await pause.getByText(/Brustpresse/i).first().waitFor();
    assert.match(await pause.innerText(), /ATLAS/i);
    await bild("pause");
    console.log("OK   Nach Reload weiterhin 27,5 kg und Hinweis zur Brustpresse in der Satzpause");
  } else {
    await pg.reload();
    await kopf(/Butterfly/);
    await senken.waitFor();
    await button(pg, "Vorherige Übung").tap();
    await kopf(/Brustpresse/);
    await button(stage, "Satz 2 bearbeiten").tap();
    await dialog.getByLabel("Wiederholungen", { exact: true }).fill("12");
    await button(dialog, "Korrektur speichern").tap();
    await dialog.waitFor({ state: "hidden" });
    await button(stage, /Nächste Übung.*Butterfly/).tap();
    await kopf(/Butterfly/);
    const danach = (await stand()).entries;
    assert.deepEqual(danach.m0[2], { ...vorher.m0[2], reps: "12" });
    assert.deepEqual(danach.m1, vorher.m1);
    assert.equal(await hinweis.count(), 0);
    assert.equal(await kg.inputValue(), "30");
    await bild("korrigiert");
    console.log("OK   Nach Korrektur von 8 auf 12 Wiederholungen entfällt der Hinweis beim Butterfly");
  }
  assert.deepEqual(fehler, []);
  await ctx.close();
}
