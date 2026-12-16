/** Technik in der Vorschau, Sprachausgabe und Taktgeber im isolierten Handyprofil. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { starteServer } from "./lib/testdaten.mjs";

const extern = process.env.PW_TECHNIK_BASE;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3333);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);
const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp", "lf:ss-haa"],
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
  items: ["chest_press_machine", "hip_abduction"].map((exerciseId,i) => ({
    id: "m" + i, exerciseId, sets: 2, repLow: 8, repHigh: 12, why: "", intro: "",
  })),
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
  }, { origin: url.origin, daten: { equip: ort.equip, gyms: [ort], settings, today } });
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  pg.setDefaultTimeout(20000);
  await pg.clock.setFixedTime(start);
  await pg.goto(url.origin + "/");
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const dialog = pg.getByRole("dialog");
  const karte = dialog.getByTestId("muskelkarte");
  const tipp = dialog.getByTestId("technikfehler");
  const pruefe = async (name, hilfe, text) => {
    await karte.waitFor();
    assert.match(await karte.innerText(), name);
    assert.equal(await karte.locator("svg").count(), 2);
    assert.equal(await karte.locator('[fill="var(--warnung)"]').count() > 0, hilfe);
    assert.ok(await karte.locator('[fill="var(--stufe-4)"]').count() > 0);
    assert.match(await tipp.innerText(), text);
    await button(dialog, "Bild 3 von 4 anzeigen").tap();
    assert.ok(await karte.evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
    await tipp.scrollIntoViewIfNeeded();
  };
  await pg.getByTestId("heute-bestand").waitFor();
  await button(pg, "Vorschau").tap();
  await pruefe(/Brust[\s\S]*Trizeps/, true, /Schulterblätter/);
  if (process.env.PW_TECHNIK_BILD) await pg.screenshot({path: process.env.PW_TECHNIK_BILD});
  await button(dialog, "Nächste Übung").tap();
  await pruefe(/Gesäß/, false, /Öffne die Knie/);
  await pg.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await pg.evaluate(() => localStorage.getItem("wilhelm-training-active")), null);
  assert.deepEqual(fehler, []);
  console.log("OK   Muskelkarte und Fehlerhinweis wechseln in der Vorschau bei 320 px");

  const active = {
    session: today, phase: "exercise", schemaVersion: 1, currentIndex: 0,
    startedAt: today.createdAt, backSafe: false,
    entries: {
      m0: [{ weight: "25", reps: "" }, { weight: "25", reps: "" }],
      m1: [{ weight: "15", reps: "" }, { weight: "15", reps: "" }],
    },
  };
  await pg.evaluate(({ settings, active }) => {
    localStorage.setItem("wilhelm-training-active", JSON.stringify(active));
    localStorage.setItem("wilhelm-training-settings", JSON.stringify({ ...settings, technikVorlesen: true }));
  }, { settings, active });
  await pg.addInitScript(() => {
    window.ansagen = [];
    window.wechsel = [];
    window.speechSynthesis.speak = u => {
      window.ansagen.push([u.lang, u.text]);
      u.onend?.();
    };
    const spiele = OscillatorNode.prototype.start;
    OscillatorNode.prototype.start = function (...args) {
      window.wechsel.push(this.frequency.value);
      return spiele.apply(this, args);
    };
  });
  await pg.goto(url.origin + "/workout");
  await pg.waitForFunction(() => window.ansagen.length > 0);
  const ansage = await pg.evaluate(() => window.ansagen);
  assert.equal(ansage.length, 1);
  assert.equal(ansage[0][0], "de-DE");
  assert.match(ansage[0][1], /Schulterblätter/);
  const stage = pg.getByTestId("stage-order");
  const tempo = button(stage, "Bewegungstempo");
  await tempo.tap();
  await button(stage, "Drücken kürzer").tap();
  await stage.getByRole("switch", { name: "Ton beim Tempowechsel" }).tap();
  assert.ok(await stage.getByTestId("technik-tempo").evaluate(el => el.scrollWidth <= el.clientWidth));
  await button(stage, "Tempo starten").tap();
  await stage.getByRole("timer").filter({ hasText: /Bereit/ }).waitFor();
  await pg.waitForFunction(() => window.wechsel.includes(554));
  assert.deepEqual(await pg.evaluate(() => window.wechsel.slice(0, 2)), [880, 554]);
  const feld = stage.locator(".set-active").getByLabel("Wiederholungen", { exact: true });
  await feld.fill("10");
  await feld.press("Enter");
  await pg.getByRole("region", { name: "Satzpause" }).waitFor();
  assert.equal(await button(stage, "Tempo stoppen").count(), 0);
  await button(pg, "Pause beenden").tap();
  await tempo.waitFor();
  assert.match(await tempo.innerText(), /1\/3 s/);
  await pg.waitForTimeout(1200);
  assert.equal(await pg.evaluate(() => window.ansagen.length), 1);
  assert.deepEqual(fehler, []);
  console.log("OK   Ein Techniktipp, individuelle Tempo-Töne und Stopp beim Satzende");
  await ctx.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
