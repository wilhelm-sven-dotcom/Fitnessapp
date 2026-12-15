/** Lokale Mobile-Prüfung mit isoliertem, bereits begonnenem Studio-Training. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { starteServer } from "./lib/testdaten.mjs";

const { STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const { server, base } = await starteServer(spawn, 3295);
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
  timeBudgetMin: 45,
  orteM1: true,
  geraeteM1: true,
  activeGymId: ort.id,
  nurStudioId: ort.id,
  studioHanteln: true,
  voiceCues: false,
};
const zeit = new Date("2026-03-19T13:00:00Z");
const today = {
  id: "test",
  date: "2026-03-19",
  source: "manuell",
  edited: true,
  variant: "normal",
  schemaVersion: 1,
  name: "Studio",
  focus: "Training",
  briefing: "",
  createdAt: zeit.toISOString(),
  items: ["chest_press_machine", "pec_deck", "leg_press"].map((exerciseId, i) => ({
    id: "m" + i,
    exerciseId,
    sets: i === 2 ? 1 : 2,
    repLow: 8,
    repHigh: 12,
    why: "",
    intro: "",
  })),
};
const active = {
  session: today,
  currentIndex: 0,
  phase: "exercise",
  startedAt: zeit.toISOString(),
  backSafe: false,
  schemaVersion: 1,
  entries: {
    m0: [
      { warmup: true, weight: "20", reps: "5" },
      { weight: "42.5", reps: "" },
      { weight: "42.5", reps: "" },
    ],
    m1: [
      { weight: "30", reps: "" },
      { weight: "30", reps: "" },
    ],
    m2: [{ weight: "80", reps: "" }],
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
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    return url.origin === base && !url.pathname.startsWith("/api/")
      ? route.continue()
      : route.abort();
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
    { origin: base, daten: { settings, equip, gyms: [ort], today, active } },
  );
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", (e) => fehler.push(e.message));
  pg.setDefaultTimeout(20000);
  await pg.clock.setFixedTime(zeit);
  const stand = () =>
    pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")));
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const stage = pg.getByTestId("stage-order");
  const kopf = (name) => stage.getByRole("heading", { name }).waitFor();
  const dialog = pg.getByRole("dialog");
  const pause = pg.getByRole("region", { name: "Satzpause" });
  const eintragen = async (wdh) => {
    const feld = stage.locator(".set-active").getByLabel("Wiederholungen", { exact: true });
    await feld.fill(wdh);
    await feld.press("Enter");
    await pause.waitFor();
    assert.equal(await button(stage, "Gerät besetzt").count(), 0);
    await button(pause, "2").click();
    await button(pause, "Pause beenden").click();
    await pause.waitFor({ state: "hidden" });
  };

  await pg.goto(base + "/workout");
  await kopf(/Brustpresse/);
  await eintragen("10");
  const vorher = await stand();
  assert.equal(vorher.entries.m0[1].rir, 2);
  await button(stage, "Gerät besetzt").click();
  await dialog.getByText("Beinpresse", { exact: true }).waitFor();
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await button(dialog, "Hier bleiben").click();
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(await stand(), vorher);
  await button(stage, "Gerät besetzt").click();
  await button(dialog, "Reihenfolge ändern").click();
  await kopf(/Beinpresse/);
  const neu = await stand();
  assert.deepEqual(
    neu.session.items.map((item) => item.id),
    ["m2", "m0", "m1"],
  );
  assert.deepEqual(neu.zurueckgestellt, ["m0"]);
  assert.deepEqual(neu.entries, vorher.entries);
  console.log("OK   Abbrechen ohne Änderung und Beinpresse vorziehen bei unveränderten Sätzen");

  await pg.reload();
  await kopf(/Beinpresse/);
  assert.deepEqual((await stand()).entries, vorher.entries);
  await pg.getByRole("button", { name: /^Einheit im Überblick/ }).click();
  await dialog.getByText("Zurückgestellt", { exact: true }).waitFor();
  await pg.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await eintragen("9");
  await stage.getByRole("button", { name: /Nächste Übung.*Brustpresse/ }).click();
  await kopf(/Brustpresse/);
  await pg.getByText(/Zurück am Gerät/).waitFor();
  assert.equal(
    await stage.locator(".set-active").getByLabel("Gewicht in kg", { exact: true }).inputValue(),
    "42.5",
  );
  await eintragen("8");
  const ende = await stand();
  assert.deepEqual(
    ende.entries.m0.filter((s) => !s.warmup).map((s) => [s.weight, s.reps, s.rir]),
    [
      ["42.5", "10", 2],
      ["42.5", "8", 2],
    ],
  );
  assert.equal(ende.entries.m2[0].reps, "9");
  assert.deepEqual(ende.entries.m1, vorher.entries.m1);
  assert.ok(!ende.zurueckgestellt?.length);
  assert.deepEqual(fehler, []);
  console.log(
    "OK   Nach Reload zurück am ersten offenen Satz, mit gleicher Last und ohne Doppeleintrag",
  );
  await ctx.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
