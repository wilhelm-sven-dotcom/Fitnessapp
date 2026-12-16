/** Unverbindliche Vorschau, Speichern, Zielerreichung und Satzkorrektur. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { S, SETTINGS, starteServer } from "./lib/testdaten.mjs";

const { STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const ort = {
  id: "gym_studio", name: "Teststudio", equip, nurGeraete: true,
  nurLifeFitness: true, lifeFitnessWeightStep: 2.5,
};
const settings = {
  ...SETTINGS("light"), aiPlanning: false, coachLive: false, orteM1: true,
  geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: true,
};
const start = new Date("2026-03-19T13:00:00Z");
const log = [65, 67.5, 70, 72.5, 75].map((kg, i) => ({
  date: new Date(start.getTime() - (30 - 7 * i) * 86400000).toISOString(),
  dayKey: "today", dayName: "Studio", focus: "Kraft", ort: ort.name, ortId: ort.id,
  exercises: [{
    id: "chest_press_machine", name: "Brustpresse (Maschine)", unit: "Wdh",
    modell: "lf:ss-cp", sets: [S(kg, 10, 2), S(kg, 9, 2)],
  }],
}));
const { server, base } = await starteServer(spawn, 3332);
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium",
  });
  const pg = await browser.newPage({
    viewport: { width: 320, height: 700 }, locale: "de-DE", timezoneId: "Europe/Berlin",
    reducedMotion: "reduce", serviceWorkers: "block",
  });
  await pg.route("**/*", route => {
    const url = new URL(route.request().url());
    return url.origin === base && !url.pathname.startsWith("/api/") ? route.continue() : route.abort();
  });
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  await pg.addInitScript(daten => {
    if (localStorage.getItem("wilhelm-training-settings")) return;
    for (const [k, v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { settings, equip, gyms: [ort], log });
  await pg.clock.setFixedTime(start);
  await pg.goto(base + "/fortschritt");
  const ziel = pg.getByTestId("kraftziel");
  const dialog = pg.getByRole("dialog", { name: "Kraftziel und Prognose" });
  const prognose = dialog.getByTestId("zielprognose");
  await ziel.click();
  await dialog.getByRole("combobox").selectOption("chest_press_machine");
  await dialog.getByLabel("Wiederholungen", { exact: true }).fill("10");
  assert.match(await dialog.innerText(), /LF1 011 · Insignia Chest Press/);
  assert.match(await prognose.innerText(), /Vorschau · 80 kg × 10/);
  assert.match(await prognose.innerText(), /24.03.26 – 07.04.26 · noch 5 kg/);
  await dialog.getByRole("button", { name: "+5 kg · 80 kg" }).click();
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  if (process.env.PW_PROGNOSE_BILD) {
    await prognose.scrollIntoViewIfNeeded();
    await pg.screenshot({path: process.env.PW_PROGNOSE_BILD});
  }
  await dialog.getByRole("button", { name: "Ziel speichern" }).click();
  await dialog.waitFor({ state: "hidden" });
  await pg.waitForFunction(() => JSON.parse(localStorage.getItem("wilhelm-training-settings")).kraftziele?.[0]?.modell === "lf:ss-cp");
  const aktualisiere = async kg => {
    log[4].exercises[0].sets[0].weight = String(kg);
    await pg.evaluate(daten => localStorage.setItem("wilhelm-training-log", JSON.stringify(daten)), log);
    await pg.reload();
  };
  await aktualisiere(80);
  await ziel.getByText("Ziel erreicht", { exact: true }).waitFor();
  await ziel.click();
  assert.match(await prognose.innerText(), /Nächstes Ziel · 85 kg × 10/);
  await aktualisiere(75);
  await ziel.getByText("Dein Kraftziel", { exact: true }).waitFor();
  assert.match(await ziel.innerText(), /Grob 1–3 Wochen/);
  assert.deepEqual(fehler, []);
  console.log("OK   LF1 011, Vorschau +5 kg, Zielwechsel und Korrektur bei 320 px");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
