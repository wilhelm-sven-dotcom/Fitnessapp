/**
 * Lokales Handyprofil mit sechs vergleichbaren Krafttagen an derselben
 * Brustpresse. Nach dem Build mit node scripts/pruefe-lernpausen.mjs starten.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { starteServer, S } from "./lib/testdaten.mjs";

const { server, base } = await starteServer(spawn, 3298);
const beginn = new Date("2026-03-19T13:00:00Z");
const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp"],
  nurGeraete: true, nurLifeFitness: true, studioHanteln: false,
};
const settings = {
  onboarded: true, splash: "aus", theme: "light", benchMigrated: true, themeMigratedM72: true,
  aiPlanning: false, coachLive: false, voiceCues: false, timeBudgetMin: 45,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: false,
};
const exerciseId = "chest_press_machine";
const log = [6, 5, 4, 3, 2, 1].map((n) => ({
  date: new Date(beginn.getTime() - n * 4 * 86400000).toISOString(),
  dayKey: "today", dayName: "Training", focus: "Kraft", ortId: ort.id, ort: ort.name,
  exercises: [{
    id: exerciseId, name: "Brustpresse", modell: ort.equip[0], unit: "Wdh",
    sets: [S(50, 10, 2), { ...S(50, n % 2 ? 8 : 10, 2), pauseDavorSek: n % 2 ? 120 : 150 }],
  }],
}));
const today = {
  id: "test", date: "2026-03-19", source: "manuell", edited: true,
  variant: "normal", schemaVersion: 1, name: "Pausentest", focus: "Training",
  briefing: "", createdAt: beginn.toISOString(),
  items: [{ id: "p", exerciseId, sets: 2, repLow: 8, repHigh: 12, why: "", intro: "" }],
};
const active = {
  session: today, phase: "exercise", schemaVersion: 1, currentIndex: 0,
  startedAt: beginn.toISOString(), backSafe: false,
  entries: { p: [{ weight: "50", reps: "" }, { weight: "50", reps: "" }] },
};
const button = (el, name) => el.getByRole("button", { name, exact: true });
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const pg = await browser.newPage({
    viewport: { width: 375, height: 760 }, timezoneId: "Europe/Berlin",
    locale: "de-DE", reducedMotion: "reduce", serviceWorkers: "block",
  });
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  await pg.route("**/*", route => {
    const ziel = new URL(route.request().url());
    return ziel.origin === base && !ziel.pathname.startsWith("/api/") ? route.continue() : route.abort();
  });
  await pg.addInitScript(({ base, daten }) => {
    if (location.origin !== base || localStorage.getItem("wilhelm-training-settings")) return;
    for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { base, daten: { equip: ort.equip, settings, log, gyms: [ort], today, active } });
  const zeit = (sek) => pg.clock.setFixedTime(new Date(beginn.getTime() + sek * 1000));
  const pause = pg.getByRole("region", { name: "Satzpause" });
  const eintragen = async (reps, dauer) => {
    const feld = pg.locator(".set-active").getByLabel("Wiederholungen", { exact: true });
    await feld.fill(reps);
    await feld.press("Enter");
    await pause.getByText("von " + dauer, { exact: true }).waitFor();
    await button(pause, "2").click();
  };
  await zeit(0);
  await pg.goto(base + "/workout");
  await eintragen("10", "2:30");
  const warum = pause.getByText("+30 s zum Test.", { exact: true });
  await warum.waitFor();
  await zeit(35);
  await pg.reload();
  await warum.waitFor();
  await button(pause, "Pause 15 Sekunden kürzer").click();
  await pause.getByText("von 2:15", { exact:true }).waitFor();
  await warum.waitFor({state:"hidden"});
  await zeit(127);
  await button(pause, "Pause beenden").click();
  await zeit(160);
  await eintragen("9", "2:00");
  await button(pause, "Pause beenden").click();
  console.log("OK   +30 s mit Begründung, Neuladen und manueller Änderung, kein Zuschlag am Ende");
  await pg.getByLabel("Training beenden").click();
  await pg.getByRole("dialog").getByText("Zum Abschluss").click();
  await pg.getByText("Gut", { exact: true }).click();
  await pg.getByText("Beenden & speichern").click();
  await pg.waitForFunction(() => JSON.parse(localStorage.getItem("wilhelm-training-log")).length === 7);
  const verlauf = await pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-log")));
  const station = verlauf.at(-1).exercises[0];
  assert.equal(station.modell, "lf:ss-cp");
  assert.equal(station.sets[0].pauseDavorSek, undefined);
  assert.equal(station.sets[1].pauseDavorSek, 127);
  assert.deepEqual(fehler, []);
  console.log("OK   Folgesatz mit 127 s gemessener Pause statt 135 s Timer und eindeutigem Modell gespeichert");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
