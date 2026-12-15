/**
 * Persönliche Ziele, Geräte- und Hantelstufen, Meilensteine, Muskeltrends.
 * Nach npm run build mit node scripts/pruefe-kraftziel.mjs ausführen.
 * PW_KRAFTZIEL_BASE prüft nur öffentliche Seiten im leeren Browserprofil.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { S, starteServer } from "./lib/testdaten.mjs";

const { STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const extern = process.env.PW_KRAFTZIEL_BASE;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3296);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);
const ort = {
  id: "gym_studio",
  name: "Teststudio",
  equip,
  nurGeraete: true,
  nurLifeFitness: true,
  lifeFitnessWeightStep: 2.5,
  weightStep: 1.25,
};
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
  studioHanteln: true,
};
const start = new Date("2026-03-19T13:00:00Z");
const datum = (t) => new Date(start.getTime() - t * 86400000).toISOString();
const uebung = (id, name, kg) => ({ id, name, unit: "Wdh", sets: [S(kg, 10, 2), S(kg, 9, 2)] });
const training = (tage, kg) => ({
  date: datum(tage),
  dayKey: "today",
  dayName: "Studio",
  focus: "Kraft",
  ort: ort.name,
  ortId: ort.id,
  exercises: [
    uebung("chest_press_machine", "Brustpresse (Maschine)", kg),
    uebung("leg_press", "Beinpresse", 120),
  ],
});
const log = [
  { ...training(32, 100), ort: "Anderer Ort", ortId: "anderer_ort" },
  ...[30, 23, 16, 9, 2].map((tage, i) => training(tage, 65 + i * 2.5)),
];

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
  await ctx.route("**/*", async (route) => {
    const req = route.request(),
      ziel = new URL(req.url());
    if (
      ziel.origin !== url.origin ||
      !["GET", "HEAD"].includes(req.method()) ||
      ziel.pathname.startsWith("/api/")
    )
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
    { origin: url.origin, daten: { settings, equip, gyms: [ort], log } },
  );
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", (e) => fehler.push(e.message));
  pg.setDefaultTimeout(20000);
  await pg.clock.setFixedTime(start);
  await pg.goto(url.origin + "/fortschritt");
  const ziel = pg.getByTestId("kraftziel");
  const dialog = pg.getByRole("dialog", { name: "Kraftziel und Prognose" });
  const wahl = dialog.getByRole("combobox");
  const last = dialog.getByLabel("Zielgewicht (kg)");
  const sichern = dialog.getByRole("button", { name: "Ziel speichern" });
  await ziel.click();
  await wahl.selectOption("chest_press_machine");
  await last.fill("81,25");
  assert.ok(await sichern.isDisabled());
  await last.fill("80");
  await dialog.getByLabel("Wiederholungen", { exact: true }).fill("10");
  assert.match(await dialog.innerText(), /5 Vergleichstage/);
  assert.match(await dialog.innerText(), /Grob 1–3 Wochen/);
  assert.doesNotMatch(await dialog.innerText(), /100 kg/);
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await sichern.click();
  await dialog.waitFor({ state: "hidden" });
  await pg.reload();
  await ziel.getByText(/Brustpresse.*80 kg × 10/).waitFor();
  console.log("OK   Kraftziel und Schätzung aus 5 Tagen am selben Ort, gespeichert nach Neuladen");
  await ziel.click();
  await wahl.selectOption("bench_db");
  await last.fill("21,25");
  assert.ok(await sichern.isEnabled());
  assert.match(await dialog.innerText(), /Pro Hantel · Gewichtsstufe 1,25 kg/);
  assert.doesNotMatch(await dialog.innerText(), /Grob .+ Wochen/);
  await sichern.click();
  await dialog.waitFor({ state: "hidden" });
  await ziel.click();
  await wahl.selectOption("chest_press_machine");
  assert.equal(await last.inputValue(), "80");
  await pg.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  console.log("OK   1,25 kg pro Hantel, 2,5 kg an der Maschine und getrennte Ziele");
  await pg.getByRole("button", { name: "Muskeln", exact: true }).click();
  await pg.getByText("Entwicklung je Muskelgruppe", { exact: true }).waitFor();
  await pg.getByText("Fortschritt bestätigt", { exact: true }).waitFor();
  await pg.getByText("Leistung gleich geblieben", { exact: true }).waitFor();
  assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  console.log("OK   Bestätigter Brust-Trend, gleichbleibende Beinpresse, kein seitlicher Überlauf");
  const erweitert = [...log, training(0, 80)];
  await pg.evaluate((einheiten) => {
    const key = "wilhelm-training-log";
    const alt = JSON.parse(localStorage.getItem(key));
    if (alt.length !== einheiten.length - 1) throw new Error("Verlauf ungewollt verändert");
    localStorage.setItem(key, JSON.stringify(einheiten));
  }, erweitert);
  await pg.reload();
  await ziel.click();
  await wahl.selectOption("chest_press_machine");
  await dialog.getByText("Erstmals erreicht am 19.03.26.", { exact: true }).waitFor();
  await dialog.getByText("Ziel · 80 kg × 10", { exact: true }).waitFor();
  await dialog.getByRole("button", { name: "Ziel entfernen" }).click();
  await dialog.waitFor({ state: "hidden" });
  assert.match(await ziel.innerText(), /21,25 kg/);
  assert.deepEqual(
    await pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-log"))),
    erweitert,
  );
  assert.deepEqual(fehler, []);
  console.log(
    "OK   Ziel erreicht, Meilenstein datiert, einzelnes Ziel entfernt, Protokoll vollständig",
  );
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
