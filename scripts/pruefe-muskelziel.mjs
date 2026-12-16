/** Aufbauziele und Monatsbericht auf einem schmalen Handy im Testprofil. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { starteServer, S } from "./lib/testdaten.mjs";

const { server, base } = await starteServer(spawn, 3323);
const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp", "lf:ss-rw", "lf:ss-lp"],
  nurGeraete: true, nurLifeFitness: true, studioHanteln: false,
};
const settings = {
  onboarded: true, benchMigrated: true, themeMigratedM72: true, theme: "light",
  aiPlanning: false, coachLive: false, splash: "aus", orteM1: true, geraeteM1: true,
  activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: false,
  athleteProfile: { goals: ["aufbau"] },
};
const log = [-23, 2, 5, 9, 12, 16].map(tag => ({
  date: new Date(Date.UTC(2026, 2, tag, 10)).toISOString(), dayKey: "today",
  dayName: "Training", focus: "Kraft", ortId: ort.id, ort: ort.name,
  exercises: [{
    id: "chest_press_machine", name: "Brustpresse", unit: "Wdh", modell: "lf:ss-cp",
    sets: Array.from({ length: 3 }, () => S(tag > 5 ? 52.5 : 50, 10)),
  }],
}));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    viewport: { width: 320, height: 640 }, locale: "de-DE", timezoneId: "Europe/Berlin",
    reducedMotion: "reduce", serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", ws => ws.close());
  await ctx.route("**/*", route => {
    const req = route.request();
    const ziel = new URL(req.url());
    return ziel.origin === base && !ziel.pathname.startsWith("/api/") && ["HEAD", "GET"].includes(req.method())
      ? route.continue() : route.abort();
  });
  await ctx.addInitScript(({ base, daten }) => {
    if (location.origin !== base || localStorage.getItem("wilhelm-training-settings")) return;
    for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { base, daten: { equip: ort.equip, settings, log, gyms: [ort] } });
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  await pg.clock.setFixedTime(new Date("2026-03-19T13:00:00Z"));
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const dialog = pg.getByRole("dialog", { name: "Deine Aufbauziele" });
  const profil = () => pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-settings")).athleteProfile);
  const bild = async name => {
    if (process.env.PW_MUSKEL_BILDER)
      await pg.screenshot({ path: process.env.PW_MUSKEL_BILDER + "-" + name + ".png" });
  };

  await pg.goto(base + "/fortschritt");
  await button(pg, "Muskeln").click();
  await button(pg, "Aufbauziele wählen").click();
  await button(dialog, "Brust").click();
  await button(dialog, "Rücken").click();
  assert.ok(await button(dialog, "Bizeps").isDisabled());
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  await button(dialog, "Aufbauziele speichern").click();
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual((await profil()).fokusMuskeln, ["chest", "back"]);
  await pg.reload();
  await button(pg, "Muskeln").click();
  const brust = pg.getByRole("region", { name: "Aufbauziel Brust" });
  await brust.getByText("3 von 7 Sätzen").waitFor();
  await bild("ziele");
  await button(pg, "Aufbauziele ändern").click();
  await button(dialog, "Rücken").click();
  await button(dialog, "Aufbauziele speichern").click();
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(await profil(), { goals: ["aufbau"], fokusMuskeln: ["chest"] });
  console.log("OK   Zwei Aufbauziele, Wochenfortschritt, Neuladen und Änderung bei 320 px");

  await button(pg, "Übersicht").click();
  await button(pg, "Monatscheck öffnen").click();
  const bilanz = pg.getByRole("region", { name: "Muskelbilanz" });
  await bilanz.getByText("Brust", { exact: true }).click();
  const text = await bilanz.innerText();
  assert.match(text, /15 direkt/);
  assert.match(text, /im Vormonat/);
  assert.match(text, /50 kg × 10 → 52,5 kg × 10/);
  assert.match(text, /Leistung steigt/);
  assert.match(text, /7,5 Sätze/);
  assert.ok(await bilanz.evaluate(el => el.scrollWidth <= el.clientWidth));
  await bild("monat");
  assert.deepEqual(fehler, []);
  console.log("OK   Monatsbericht mit Vorperiodenvergleich, Kraftleistung und indirekten Sätzen");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
