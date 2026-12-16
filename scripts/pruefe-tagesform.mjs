/** Check-in vor dem Start mit einem frei erfundenen Health-Auszug.
 * Der Browser hat keinen Zugriff auf Nutzerkonten oder externe Dienste. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { starteServer } from "./lib/testdaten.mjs";

const { STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const extern = process.env.PW_TAGESFORM_BASE;
const { server, base } = extern ? { base: new URL(extern).origin } : await starteServer(spawn, 3297);
assert.ok(/^https?:\/\//.test(base));
const ort = { id: "gym_studio", name: "Teststudio", equip, nurGeraete: true, nurLifeFitness: true };
const settings = {
  onboarded: true,
  benchMigrated: true,
  themeMigratedM72: true,
  theme: "light",
  splash: "aus",
  autoregOn: true,
  aiPlanning: false,
  coachLive: false,
  timeBudgetMin: 45,
  orteM1: true,
  geraeteM1: true,
  activeGymId: ort.id,
  nurStudioId: ort.id,
  studioHanteln: false,
};
const start = new Date("2026-03-19T13:00:00Z");
const today = {
  id: "test",
  date: "2026-03-19",
  source: "manuell",
  edited: true,
  variant: "normal",
  schemaVersion: 1,
  name: "Testplan",
  focus: "Kraft",
  briefing: "",
  createdAt: start.toISOString(),
  items: ["seated_leg_curl", "chest_press_machine"].map((exerciseId, i) => ({
    exerciseId,
    id: "m" + i,
    sets: 3,
    repLow: 8,
    repHigh: 12,
    why: "",
    intro: "",
  })),
};
const button = (el, name) => el.getByRole("button", { name, exact: true });
let browser;

try {
  browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium",
  });
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 760 },
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", (ws) => ws.close());
  const fehler = [];
  await ctx.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (
      /testgeheimnis|aktivMinGestern|ruhepuls|schlafMin|hrvMs/i.test(req.url() + (req.postData() ?? ""))
    )
      fehler.push("Exportdaten im Netzwerk");
    if (
      url.origin !== base ||
      !["GET", "HEAD"].includes(req.method()) ||
      url.pathname.startsWith("/api/")
    )
      return route.abort();
    const headers = await req.allHeaders();
    delete headers.cookie;
    delete headers.authorization;
    return route.continue({ headers });
  });
  await ctx.addInitScript(
    ({ origin, daten }) => {
      if (location.origin !== origin || localStorage.getItem("wilhelm-training-settings")) return;
      for (const [k, v] of Object.entries(daten))
        localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
    },
    { origin: base, daten: { settings, today, equip, gyms: [ort] } },
  );
  const pg = await ctx.newPage();
  pg.on("pageerror", (e) => fehler.push(e.message));
  pg.setDefaultTimeout(20000);
  await pg.clock.setFixedTime(start);
  await pg.goto(base + "/");
  const plan = pg.getByTestId("heute-bestand");
  await plan.filter({ hasText: "6 Sätze" }).waitFor();
  const dialog = pg.getByRole("dialog", { name: "Tagesform", exact: true });
  const gruppe = (name) => dialog.getByRole("group", { name, exact: true });
  const schlaf = button(gruppe("Schlaf"), "schlecht");

  await button(pg, "Tagesform prüfen").click();
  const health = dialog.locator("summary").filter({ hasText: "Apple Health" });
  await health.click();
  await button(dialog, "Werte eingeben").click();
  const hrv = dialog.getByLabel("HRV (ms) aktuell");
  await hrv.fill("301");
  await button(dialog, "Werte auswerten").click();
  await dialog.getByText(/Prüfe die HRV/).waitFor();
  await health.click();
  await hrv.waitFor({ state: "detached" });
  await health.click();
  await button(dialog, "Werte eingeben").click();
  assert.equal(await hrv.inputValue(), "", "Schließen verwirft angefangene Messwerte");
  await pg.setViewportSize({ width: 320, height: 568 });
  await hrv.fill("38");
  await dialog.getByLabel("HRV (ms) üblich").fill("60");
  await dialog.getByLabel("Ruhepuls aktuell").fill("65");
  await dialog.getByLabel("Ruhepuls üblich").fill("54");
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  await button(dialog, "Werte auswerten").click();
  await dialog.getByText("38 ms · sonst 60 ms").waitFor();
  const hinweis = dialog.getByText(/niedrigere HRV als üblich/);
  await hinweis.waitFor();
  const energie = button(gruppe("Energie"), "schlecht");
  assert.equal(await energie.getAttribute("aria-pressed"), "false");
  await pg.setViewportSize({ width: 375, height: 760 });
  if (process.env.PW_TAGESFORM_BILD) {
    await hinweis.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await pg.screenshot({ path: process.env.PW_TAGESFORM_BILD });
  }
  await button(dialog, "Energie auf „schlecht“ setzen").click();
  assert.equal(await energie.getAttribute("aria-pressed"), "true");
  await button(gruppe("Energie"), "ok").click();
  assert.equal(await energie.getAttribute("aria-pressed"), "false");
  console.log("OK   HRV und Ruhepuls bei 320 px, Vorschlag erst nach Bestätigung und manuell änderbar");
  await dialog.getByLabel("Apple-Health-Datei").setInputFiles({
    name: "kurzbefehl.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        datum: today.date,
        schlafMin: 320,
        ruhepuls: 58,
        hrvMs: 43,
        aktivMinGestern: 20,
        notiz: "Testgeheimnis",
      }),
    ),
  });
  await dialog.getByText(/58 Schläge/).waitFor();
  await dialog.getByText(/43 ms · Vergleich fehlt/).waitFor();
  assert.equal(await schlaf.getAttribute("aria-pressed"), "false");
  await button(dialog, "Schlaf auf „schlecht“ setzen").click();
  assert.equal(await schlaf.getAttribute("aria-pressed"), "true");
  await button(dialog, "Tagesform übernehmen").click();
  await plan.filter({ hasText: "4 Sätze" }).waitFor();
  console.log(
    "OK   Health-Auszug setzt den Schlaf nur nach Bestätigung, der Plan sinkt von sechs auf vier Sätze",
  );

  await button(pg, "Tagesform ändern").click();
  assert.equal(await schlaf.getAttribute("aria-pressed"), "true");
  await button(gruppe("Schlaf"), "gut").click();
  await button(gruppe("Energie"), "gut").click();
  await button(gruppe("Muskelkater"), "stark").click();
  await button(dialog, "Muskelerholung").waitFor();
  await button(dialog, "Tagesform übernehmen").click();
  await dialog.waitFor({ state: "hidden" });
  await plan.filter({ hasText: "4 Sätze" }).waitFor();
  await pg.getByTestId("start").click();
  await pg.getByLabel("Aufwärmen beenden").click();
  await pg.getByTestId("stage-order").waitFor();
  await pg.waitForFunction(() => localStorage.getItem("wilhelm-training-active") !== null);
  const aktiv = await pg.evaluate(() =>
    JSON.parse(localStorage.getItem("wilhelm-training-active")),
  );
  assert.deepEqual(
    aktiv.session.items.map((x) => x.sets),
    [2, 2],
  );
  assert.equal(aktiv.readiness.soreness, 2);
  assert.equal(aktiv.readiness.sleep, 3);
  assert.ok(aktiv.readiness.score < 0.4);
  assert.doesNotMatch(
    await pg.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
    /testgeheimnis|aktivMinGestern|ruhepuls|schlafMin|hrvMs/i,
  );
  assert.deepEqual(fehler, []);
  console.log(
    "OK   Starker Muskelkater bremst trotz guter Energie, Start ohne zweite Frage oder Health-Rohdaten",
  );
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
