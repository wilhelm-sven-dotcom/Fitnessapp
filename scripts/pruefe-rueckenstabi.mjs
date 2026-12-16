/** Rücken-Stabi nach dem Krafttraining. Isoliertes Handyprofil, ausschließlich
 * öffentliche App-Dateien. Optional PW_STABI_BASE und PW_STABI_BILDER (PNG-Präfix). */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { S, starteServer } from "./lib/testdaten.mjs";

const extern = process.env.PW_STABI_BASE;
const bilder = process.env.PW_STABI_BILDER;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3326);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);
const ort = {
  id: "gym_studio", name: "Studio", equip: ["lf:ss-cp"],
  nurGeraete: true, nurLifeFitness: true, lifeFitnessWeightStep: 2.5, studioHanteln: true,
};
const settings = {
  onboarded: true, theme: "light", splash: "aus", benchMigrated: true, themeMigratedM72: true,
  activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: true, orteM1: true, geraeteM1: true,
  aiPlanning: false, coachLive: false, voiceCues: false, autoregOn: false,
};
const exerciseId = "chest_press_machine";
const today = {
  id: "kraft", date: "2026-03-19", source: "manuell", edited: true,
  variant: "normal", schemaVersion: 1, name: "Studio", focus: "Kraft",
  briefing: "", createdAt: "2026-03-19T12:50:00.000Z",
  items: [{ id: "p", exerciseId, sets: 1, repLow: 8, repHigh: 12, why: "", intro: "" }],
};
const active = {
  session: today, phase: "finish", schemaVersion: 1, currentIndex: 0,
  startedAt: today.createdAt, backSafe: false, entries: { p: [S(50, 10, 2)] },
};
const dead = { id: "deadbug", proSeite: 3 };
const bird = { id: "birddog", proSeite: 4 };
const button = (el, name) => el.getByRole("button", { name, exact: true });

let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    locale: "de-DE", timezoneId: "Europe/Berlin", reducedMotion: "no-preference", serviceWorkers: "block",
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
  const lies = key => pg.evaluate(k => JSON.parse(localStorage.getItem("wilhelm-training-" + k)), key);
  const foto = async name => {
    if (!bilder) return;
    await pg.evaluate(() => document.fonts.ready.then(() => undefined));
    await pg.screenshot({ path: bilder + "-" + name + ".png" });
  };
  const ampel = pg.getByRole("group", { name: "Unterer Rücken" });
  const stabi = pg.getByRole("region", { name: "Rücken-Stabi" });
  const start = button(stabi, "Rücken-Stabi starten");
  const speichern = button(pg, "Beenden & speichern");
  const dialog = name => pg.getByRole("dialog", { name, exact: true });
  const animation = async (name, id) => {
    const sheet = dialog(name);
    await sheet.waitFor();
    const bild = sheet.locator("[data-phasen]");
    await bild.waitFor();
    await bild.evaluate(async el => {
      const img = new Image();
      img.src = getComputedStyle(el).backgroundImage.match(/url\(["']?([^"')]+)/)[1];
      await img.decode();
      if (!img.naturalWidth) throw new Error("Bewegungsbild fehlt");
    });
    await button(sheet, "Bewegung anhalten").tap();
    await button(sheet, "Bewegung abspielen").tap();
    await button(sheet, "Bewegung anhalten").waitFor();
    // Zweite Hälfte der Bewegung im Bildschirmfoto festhalten.
    await pg.waitForFunction(() => {
      const bild = document.querySelector('[role="dialog"] [data-phasen]');
      return bild && parseFloat(getComputedStyle(bild).backgroundPositionX) >= 99;
    });
    await foto(id);
    return sheet;
  };
  await pg.clock.setFixedTime(new Date("2026-03-19T13:00:00Z"));
  await pg.goto(url.origin + "/workout");
  await ampel.waitFor();
  for (const wahl of [null, "Mittel", "Gereizt"]) {
    if (wahl) await button(ampel, wahl).tap();
    assert.ok(!(await start.isVisible()) || await start.isDisabled(), "Kein Start bei " + wahl);
    assert.ok(await speichern.isVisible() && await speichern.isEnabled());
  }
  console.log("OK   Ohne positive Rückenampel kein Zusatzblock, reguläres Speichern bleibt möglich");
  await button(ampel, "Gut").tap();
  await start.waitFor();
  await stabi.getByText("Bird Dog", { exact: true }).waitFor();
  await stabi.getByText("Dead Bug", { exact: true }).waitFor();
  await stabi.scrollIntoViewIfNeeded();
  await pg.waitForLoadState("networkidle");
  await foto("auswahl");
  await start.tap();
  const erste = await animation("Dead Bug", "deadbug");
  await button(erste, "Eine je Seite weniger").tap();
  await erste.getByText("3 je Seite", { exact: true }).waitFor();
  await button(erste, "Übung erledigt").tap();
  await dialog("Bird Dog").waitFor();
  const zwischenstand = await lies("active");
  assert.equal(zwischenstand.backTraffic, "green");
  assert.deepEqual(zwischenstand.rueckenStabi, [dead]);
  assert.deepEqual(zwischenstand.entries, active.entries);
  await pg.reload();
  const fortsetzen = button(stabi, "Stabi fortsetzen");
  await fortsetzen.waitFor();
  assert.equal(await button(ampel, "Gut").getAttribute("aria-pressed"), "true");
  assert.deepEqual((await lies("active")).rueckenStabi, [dead]);
  await fortsetzen.tap();
  const zweite = await animation("Bird Dog", "birddog");
  await zweite.getByText("4 je Seite", { exact: true }).waitFor();
  await button(zweite, "Übung erledigt").tap();
  await stabi.getByText(/Block abgeschlossen/).waitFor();
  assert.deepEqual((await lies("active")).rueckenStabi, [dead, bird]);
  console.log("OK   Zwei Animationen, Wiederholungen je Seite und Fortsetzung nach Neuladen");
  await speichern.tap();
  await pg.waitForFunction(() => localStorage.getItem("wilhelm-training-active") == null);
  const log = await lies("log");
  assert.equal(log.length, 1);
  assert.equal(log[0].backTraffic, "green");
  assert.equal(log[0].exercises.length, 1);
  assert.equal(log[0].exercises[0].id, exerciseId);
  assert.deepEqual(log[0].exercises[0].sets, active.entries.p);
  assert.deepEqual(log[0].rueckenStabi, [dead, bird]);
  console.log("OK   Genau eine Einheit mit unverändertem Krafttraining und getrennten Stabi-Einträgen");
  await pg.goto(url.origin + "/fortschritt");
  await button(pg, "Verlauf").tap();
  await pg.locator("button[aria-expanded]").filter({ hasText: "Studio" }).tap();
  await pg.getByText(/Dead Bug · 3 je Seite.*Bird Dog · 4 je Seite/).waitFor();
  assert.deepEqual(fehler, []);
  console.log("OK   Der Verlauf zeigt beide Übungen mit ihren Wiederholungen je Seite");
  await pg.evaluate(daten => {
    for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { active, today, log: [] });
  await pg.emulateMedia({ reducedMotion: "reduce" });
  await pg.setViewportSize({ width: 320, height: 568 });
  await pg.goto(url.origin + "/workout");
  await button(ampel, "Gut").tap();
  await start.tap();
  await button(erste, "Bewegung abspielen").waitFor();
  await button(erste, "Überspringen").tap();
  await button(zweite, "Stopp bei Beschwerden").tap();
  await stabi.getByText(/Heute auslassen/).waitFor();
  assert.equal(await button(ampel, "Gereizt").getAttribute("aria-pressed"), "true");
  assert.equal((await lies("active")).backTraffic, "red");
  assert.deepEqual((await lies("active")).rueckenStabi, []);
  assert.ok(!(await start.isVisible()) && await speichern.isEnabled());
  assert.deepEqual(fehler, []);
  console.log("OK   Bei 320 px Standbild, Überspringen und sofortiger Stopp ohne zusätzlichen Satz");
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
