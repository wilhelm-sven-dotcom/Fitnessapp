/** Persönliche Einstellungen und mehrere passende Modelle im isolierten Handyprofil. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { starteServer } from "./lib/testdaten.mjs";

const extern = process.env.PW_GERAETEWERTE_BASE;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3321);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);
const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-haa", "lf:ss-shb"],
  nurGeraete: true, nurLifeFitness: true,
};
const settings = {
  onboarded: true, benchMigrated: true, themeMigratedM72: true, theme: "light", splash: "aus",
  autoregOn: false, aiPlanning: false, coachLive: false, voiceCues: false,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: false,
};
const start = new Date("2026-03-19T13:00:00Z");
const today = {
  id: "test", date: "2026-03-19", source: "manuell", edited: true, variant: "normal", schemaVersion: 1,
  name: "Training", focus: "Kraft", briefing: "", createdAt: start.toISOString(),
  items: [{ id: "m0", exerciseId: "hip_abduction", sets: 2, repLow: 8, repHigh: 12, why: "", intro: "" }],
};
const active = {
  session: today, currentIndex: 0, phase: "exercise", startedAt: start.toISOString(), backSafe: false, schemaVersion: 1,
  entries: { m0: [{ weight: "25", reps: "" }, { weight: "25", reps: "" }] },
};
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, locale: "de-DE",
    timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", ws => ws.close());
  await ctx.route("**/*", async route => {
    const req = route.request(), ziel = new URL(req.url());
    if (ziel.origin !== url.origin || !["GET", "HEAD"].includes(req.method()) ||
        ziel.pathname.startsWith("/api/")) return route.abort();
    const headers = await req.allHeaders();
    delete headers.cookie;
    delete headers.authorization;
    return route.continue({ headers });
  });
  await ctx.addInitScript(({ origin, daten }) => {
    if (window !== window.top || location.origin !== origin || localStorage.getItem("wilhelm-training-settings")) return;
    for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { origin: url.origin, daten: { equip: ort.equip, gyms: [ort], settings, today, active } });
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  pg.setDefaultTimeout(20000);
  await pg.clock.setFixedTime(start);
  await pg.goto(url.origin + "/workout");
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const stage = pg.getByTestId("stage-order");
  const merker = stage.getByTestId("geraetewerte");
  const editor = pg.getByRole("dialog", { name: "Geräteeinstellungen", exact: true });
  const feld = name => editor.getByLabel(name, { exact: true });
  const speichern = async () => {
    await button(editor, "Einstellungen speichern").tap();
    await editor.waitFor({ state: "hidden" });
  };
  const bild = async name => {
    if (process.env.PW_GERAETEWERTE_BILDER)
      await pg.screenshot({ path: process.env.PW_GERAETEWERTE_BILDER + "-" + name + ".png" });
  };
  await merker.tap();
  await feld("Sitzhöhe").fill("4");
  await feld("Rückenlehne").fill("B");
  await feld("Griffposition").fill("innen");
  await feld("Bewegungsradius").fill("2 bis 4");
  await feld("Persönliche Notiz").fill("Blaue Markierung");
  assert.ok(await editor.evaluate(el => el.scrollWidth <= el.clientWidth));
  await bild("eingabe");
  await speichern();
  await pg.reload();
  await merker.waitFor();
  const text = await merker.innerText();
  for (const wert of ["Sitz 4", "Lehne B", "Griff innen", "Radius 2 bis 4", "Blaue Markierung"])
    assert.ok(text.includes(wert), text);
  assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await bild("anzeige");
  await button(stage, "Anleitung").tap();
  const guide = pg.getByRole("dialog", { name: /Abduktion/ });
  const geraet = guide.getByTestId("geraetewerte");
  assert.equal(await geraet.innerText(), text);
  await geraet.tap();
  assert.equal(await feld("Sitzhöhe").inputValue(), "4");
  await feld("Sitzhöhe").fill("6");
  await speichern();
  assert.match(await geraet.innerText(), /Sitz 6/);
  console.log("OK   Fünf Werte am Gerät gespeichert, nach Reload aus der Anleitung geändert");
  await guide.getByRole("button", { name: /Nächstes Gerätefoto/ }).tap();
  assert.equal(await geraet.innerText(), "Gerät einstellen");
  await geraet.tap();
  await feld("Sitzhöhe").fill("3");
  await speichern();
  await pg.keyboard.press("Escape");
  await guide.waitFor({ state: "hidden" });
  assert.match(await merker.innerText(), /Sitz 6/);
  const wechsel = stage.getByRole("button", { name: /Nächstes Modell/ });
  await wechsel.tap();
  assert.match(await merker.innerText(), /Sitz 3/);
  await button(stage, "Anleitung").tap();
  assert.match(await geraet.innerText(), /Sitz 3/);
  await pg.keyboard.press("Escape");
  await guide.waitFor({ state: "hidden" });
  await merker.tap();
  await button(editor, "Einstellungen entfernen").tap();
  await button(editor, "Entfernen").tap();
  await editor.waitFor({ state: "hidden" });
  assert.equal(await merker.innerText(), "Gerät einstellen");
  await wechsel.tap();
  assert.match(await merker.innerText(), /Sitz 6/);
  const stand = await pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")));
  assert.deepEqual(stand.entries, active.entries);
  assert.deepEqual(fehler, []);
  console.log("OK   Modelle getrennt, Löschung nur am zweiten Modell, Trainingswerte unverändert");
  await ctx.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
