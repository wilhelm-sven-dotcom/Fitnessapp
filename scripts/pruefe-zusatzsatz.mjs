/**
 * Zusatzsätze nach Ablauf des gewählten Zeitbudgets auf einem schmalen Handy.
 * Alle Einträge bleiben im flüchtigen Testprofil. Mit PW_ZUSATZ_BASE dürfen
 * ausschließlich öffentliche Seiten und Dateien der angegebenen App laden.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { starteServer } from "./lib/testdaten.mjs";

const { STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const extern = process.env.PW_ZUSATZ_BASE;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3313);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);

const ort = {
  id: "gym_studio",
  name: "Teststudio",
  equip,
  nurGeraete: true,
  nurLifeFitness: true,
  studioHanteln: true,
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
  timeBudgetMin: 20,
  orteM1: true,
  geraeteM1: true,
  activeGymId: ort.id,
  nurStudioId: ort.id,
  studioHanteln: true,
  voiceCues: false,
};
const jetzt = new Date("2026-03-19T13:00:00Z");
const seit = new Date(jetzt.getTime() - 30 * 60_000).toISOString();
const today = {
  id: "zusatzsatz",
  date: "2026-03-19",
  source: "manuell",
  edited: true,
  variant: "normal",
  schemaVersion: 1,
  name: "Studio",
  focus: "Training",
  briefing: "",
  createdAt: seit,
  items: [
    { id: "m0", exerciseId: "chest_press_machine", sets: 4, repLow: 8, repHigh: 12, why: "", intro: "" },
    { id: "m1", exerciseId: "block_c_lauf", sets: 1, repLow: 5, repHigh: 10, why: "", intro: "" },
  ],
};
const active = {
  session: today,
  currentIndex: 0,
  phase: "exercise",
  startedAt: seit,
  backSafe: false,
  schemaVersion: 1,
  entries: {
    m0: [
      { warmup: true, weight: "20", reps: "5" },
      { weight: "40", reps: "11", rir: 3 },
      { weight: "42.5", reps: "10", rir: 2 },
      { weight: "42.5", reps: "9", rir: 1 },
      { weight: "45", reps: "" },
    ],
    m1: [{ weight: "", reps: "" }],
  },
};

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
    const req = route.request();
    const ziel = new URL(req.url());
    if (
      ziel.origin !== url.origin ||
      !["GET", "HEAD"].includes(req.method()) ||
      ziel.pathname.startsWith("/api/")
    ) return route.abort();
    const headers = await req.allHeaders();
    delete headers.cookie;
    delete headers.authorization;
    return route.continue({ headers });
  });
  await ctx.addInitScript(
    ({ origin, daten }) => {
      if (window !== window.top || location.origin !== origin || localStorage.getItem("wilhelm-training-settings"))
        return;
      for (const [k, v] of Object.entries(daten))
        localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
    },
    { origin: url.origin, daten: { settings, equip, gyms: [ort], today, active } },
  );
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", (e) => fehler.push(e.message));
  pg.on("dialog", async (d) => {
    fehler.push(d.message());
    await d.dismiss();
  });
  pg.setDefaultTimeout(20000);
  await pg.clock.setFixedTime(jetzt);
  const lesen = (key) =>
    pg.evaluate((k) => JSON.parse(localStorage.getItem("wilhelm-training-" + k)), key);
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const zusatz = (el) => button(el, "Einen Satz hinzufügen");
  const stage = pg.getByTestId("stage-order");
  const pause = pg.getByRole("region", { name: "Satzpause" });
  const offen = stage.locator(".set-active");
  const eintragen = async (wdh) => {
    const feld = offen.getByLabel("Wiederholungen", { exact: true });
    await feld.fill(wdh);
    await feld.press("Enter");
    await pause.waitFor();
    await button(pause, "2").click();
    return lesen("active");
  };
  const weiter = async () => {
    await button(pause, "Pause beenden").click();
    await pause.waitFor({ state: "hidden" });
  };
  const pruefeZusatz = async (vorher) => {
    await offen.waitFor();
    assert.equal(await zusatz(pg).count(), 0, "Nur ein offener Zusatzsatz");
    assert.equal(await pg.getByRole("dialog").count(), 0, "Kein Bestätigungsdialog");
    assert.doesNotMatch(
      await pg.locator("body").innerText(),
      /Zeitbudget|Zeitlimit|Zeit (?:ist )?überschritten|zu wenig Zeit|Zeitfenster/i,
    );
    const neu = await lesen("active");
    assert.equal(neu.session.items[0].sets, vorher.session.items[0].sets + 1);
    assert.deepEqual(neu.entries.m0.slice(0, -1), vorher.entries.m0);
    assert.deepEqual(neu.entries.m0.at(-1), { weight: "45", reps: "" });
    assert.deepEqual(neu.entries.m1, active.entries.m1);
    assert.equal(neu.startedAt, seit);
    assert.equal((await lesen("settings")).timeBudgetMin, 20);
    return neu;
  };

  await pg.goto(url.origin + "/workout");
  await stage.getByRole("heading", { name: /Brustpresse/ }).waitFor();
  assert.equal(await zusatz(pg).count(), 0);
  const vier = await eintragen("8");
  assert.deepEqual(vier.entries.m0.slice(0, 4), active.entries.m0.slice(0, 4));
  assert.equal(vier.entries.m0[4].rir, 2);
  assert.equal(vier.rest.setIdx, 4);
  assert.equal(await zusatz(stage).count(), 0);
  // Ein Neustart des Timers wäre bei unveränderter Testuhr nicht erkennbar.
  await pg.clock.setFixedTime(new Date(jetzt.getTime() + 7000));
  await zusatz(pause).click();
  const fuenf = await pruefeZusatz(vier);
  assert.equal(fuenf.rest.endsAt, vier.rest.endsAt);
  assert.equal(fuenf.rest.beginn, vier.rest.beginn);
  assert.equal(fuenf.rest.setIdx, vier.rest.setIdx);
  assert.equal(fuenf.rest.itemId, "m0");
  assert.ok(await pause.isVisible());
  console.log("OK   Zusatzsatz im Pausendock nach 30 von 20 Minuten, Pause und Einträge unverändert");

  await pg.reload();
  await pause.waitFor();
  const neu = await lesen("active");
  assert.deepEqual(neu.entries, fuenf.entries);
  assert.equal(neu.session.items[0].sets, 5);
  assert.equal(neu.rest.endsAt, vier.rest.endsAt);
  assert.equal(await zusatz(pg).count(), 0);
  await weiter();
  assert.equal(await offen.getByLabel("Gewicht in kg", { exact: true }).inputValue(), "45");
  await pg.clock.setFixedTime(new Date(jetzt.getTime() + 35000));
  const nachFuenf = await eintragen("7");
  assert.equal(nachFuenf.rest.setIdx, 5);
  assert.ok(nachFuenf.rest.endsAt > vier.rest.endsAt);
  assert.equal(nachFuenf.entries.m0[5].reps, "7");
  assert.equal(nachFuenf.entries.m0[5].pauseDavorSek, 7);
  assert.equal(await zusatz(stage).count(), 0);
  await zusatz(pause).waitFor();
  await weiter();
  console.log("OK   Nach Neuladen gleicher Zusatzsatz, neue Pause erst beim Eintragen");

  await zusatz(stage).click();
  const sechs = await pruefeZusatz(nachFuenf);
  assert.ok(!sechs.rest);
  await pg.clock.setFixedTime(new Date(jetzt.getTime() + 65000));
  const ende = await eintragen("6");
  assert.equal(ende.rest.setIdx, 6);
  assert.deepEqual(ende.entries.m0.slice(0, -1), nachFuenf.entries.m0);
  assert.equal(ende.entries.m0[6].reps, "6");
  assert.equal(await zusatz(pg).count(), 0);
  await weiter();
  assert.equal(await zusatz(pg).count(), 0);
  await stage.getByRole("button", { name: /Nächste Übung/ }).click();
  await stage.getByRole("heading", { name: /Laufband/ }).waitFor();
  await button(stage, "Als erledigt markieren").click();
  assert.equal(await zusatz(pg).count(), 0);
  console.log("OK   Zusatzsatz nach Pause, Höchstgrenze bei sechs Arbeitssätzen und kein Zusatz bei Cardio");

  await button(pg, "Training beenden").click();
  await button(pg.getByRole("dialog"), "Zum Abschluss").click();
  await pg.getByText("Wie fühlt sich dein unterer Rücken an?").waitFor();
  await pg.getByText("Gut", { exact: true }).click();
  await button(pg, "Beenden & speichern").click();
  await pg.waitForFunction(() => localStorage.getItem("wilhelm-training-active") == null);
  const log = await lesen("log");
  assert.equal(log.length, 1);
  assert.equal(log[0].date, seit);
  const brust = log[0].exercises.filter((x) => x.id === "chest_press_machine");
  assert.equal(brust.length, 1);
  assert.deepEqual(brust[0].sets, ende.entries.m0.map(({ erfasstAm, ...satz }) => satz));
  assert.deepEqual(fehler, []);
  console.log("OK   Beide Zusatzsätze, Aufwärmsatz, Gewichte und Reserve einmalig im lokalen Verlauf");
  await ctx.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
