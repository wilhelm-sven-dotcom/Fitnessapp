/** Tippfehler auf kleinem Handy. Das Profil enthält nur lokale Beispieldaten. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { starteServer } from "./lib/testdaten.mjs";

const { server, base } = await starteServer(spawn, 3322);
const equip = ["lf:ss-cp"];
const ort = {
  id: "gym_studio", name: "Teststudio", equip, nurGeraete: true, nurLifeFitness: true,
  lifeFitnessWeightStep: 2.5,
};
const settings = {
  onboarded: true, benchMigrated: true, themeMigratedM72: true, theme: "light", splash: "aus",
  autoregOn: false, aiPlanning: false, coachLive: false, voiceCues: false,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id,
};
const start = "2026-03-19T13:00:00Z";
const today = {
  id: "eingaben", date: start.slice(0, 10), source: "manuell", edited: true, variant: "normal",
  schemaVersion: 1, name: "Studio", focus: "Kraft", briefing: "", createdAt: start,
  items: [{ id: "m0", exerciseId: "chest_press_machine", sets: 3, repLow: 8, repHigh: 12, why: "", intro: "" }],
};
const active = {
  session: today, currentIndex: 0, phase: "exercise", startedAt: start, backSafe: false, schemaVersion: 1,
  entries: { m0: Array.from({ length: 3 }, () => ({ weight: "50", reps: "" })) },
};

let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, locale: "de-DE",
    timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  await ctx.route("**/*", route => {
    const req = route.request();
    const ziel = new URL(req.url());
    if (ziel.origin !== base || !["GET", "HEAD"].includes(req.method()) || ziel.pathname.startsWith("/api/"))
      return route.abort();
    return route.continue();
  });
  await ctx.addInitScript(({ base, daten }) => {
    if (window !== window.top || location.origin !== base || localStorage.getItem("wilhelm-training-settings")) return;
    for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { base, daten: { equip, settings, gyms: [ort], today, active } });
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  await pg.clock.setFixedTime(new Date(start));
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const aktiv = pg.locator(".set-active");
  const frage = pg.getByRole("dialog", { name: "Eingabe prüfen" });
  const pause = pg.getByRole("region", { name: "Satzpause" });
  const gewicht = aktiv.getByLabel("Gewicht in kg", { exact: true });
  const wdh = aktiv.getByLabel("Wiederholungen", { exact: true });
  const lese = () => pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")));
  const eingeben = async (feld, text) => { await feld.fill(text); await feld.press("Enter"); };
  const antwort = async (ja = false) => {
    const aktion = button(frage, ja ? "Trotzdem übernehmen" : "Korrigieren");
    await aktion.waitFor();
    const box = await aktion.boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= 320 && box.y + box.height <= 568);
    await aktion.tap();
    await frage.waitFor({ state: "hidden" });
  };
  await pg.goto(base + "/workout");
  await eingeben(gewicht, "500");
  await frage.waitFor();
  assert.match(await frage.innerText(), /500 kg.*50 kg/);
  assert.deepEqual((await lese()).entries, active.entries);
  if (process.env.PW_EINGABE_BILD) await pg.screenshot({ path: process.env.PW_EINGABE_BILD });
  await antwort();
  assert.equal(await gewicht.inputValue(), "50");
  await eingeben(gewicht, "397,5");
  await antwort(true);
  await button(aktiv, "Gewicht 2,5 kg mehr").tap();
  await frage.waitFor();
  assert.match(await frage.innerText(), /400 kg/);
  assert.ok((await lese()).entries.m0.every(satz => satz.weight === "397.5"));
  await antwort();
  await eingeben(gewicht, "50");
  await eingeben(wdh, "120");
  await frage.waitFor();
  assert.deepEqual((await lese()).entries, active.entries);
  assert.ok(!(await lese()).rest);
  await antwort();
  console.log("OK   Gewichtswechsel, Stepper und Wiederholungen vor dem Speichern geprüft");

  await eingeben(wdh, "10");
  await pause.waitFor();
  const vorher = await lese();
  await button(pause, "Satz 1 korrigieren").tap();
  const sheet = pg.getByRole("dialog", { name: "Satz 1 korrigieren" });
  await sheet.getByLabel("Gewicht in kg", { exact: true }).fill("500");
  await button(sheet, "Korrektur speichern").tap();
  await frage.waitFor();
  assert.deepEqual((await lese()).entries, vorher.entries);
  await antwort();
  await sheet.getByLabel("Gewicht in kg", { exact: true }).fill("52,5");
  await button(sheet, "Korrektur speichern").tap();
  await sheet.waitFor({ state: "hidden" });
  const neu = await lese();
  assert.equal(neu.entries.m0[0].weight, "52.5");
  assert.equal(neu.entries.m0[1].weight, "50");
  assert.equal(neu.rest.endsAt, vorher.rest.endsAt);
  await button(pause, "Pause beenden").tap();
  await button(pg, "Satz diktieren").tap();
  const diktat = pg.getByRole("dialog", { name: "Satz diktieren" });
  await diktat.getByRole("textbox").fill("100 Wiederholungen mit 50 Kilo");
  await button(diktat, "Satz bestätigen und eintragen").tap();
  await frage.waitFor();
  assert.deepEqual((await lese()).entries, neu.entries);
  await antwort(true);
  await pause.waitFor();
  assert.equal((await lese()).entries.m0[1].reps, "100");
  assert.deepEqual(fehler, []);
  console.log("OK   Korrektur bei laufender Pause, Diktat und bewusste Übernahme eines Ausreißers");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
