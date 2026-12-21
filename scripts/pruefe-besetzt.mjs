/** Lokale Mobile-Prüfung mit isoliertem, bereits begonnenem Studio-Training. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { starteServer } from "./lib/testdaten.mjs";

const { STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const extern = process.env.PW_BESETZT_BASE;
const bilder = process.env.PW_BESETZT_BILDER;
const { server, base } = extern ? { base: new URL(extern).origin } : await starteServer(spawn, 3295);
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
    viewport: { width: 375, height: 667 },
    isMobile: true,
    hasTouch: true,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", (ws) => ws.close());
  await ctx.route("**/*", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== base || url.pathname.startsWith("/api/") || !["GET", "HEAD"].includes(req.method()))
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
  const belegt = async (bereich, bild) => {
    const taste = button(bereich, "Gerät belegt");
    await taste.waitFor();
    assert.match(await taste.innerText(), /Belegt/);
    // Vor dem Tippen messen. Playwright würde sonst selbst scrollen.
    assert.ok(await taste.evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      const hit = document.elementFromPoint(x + width / 2, y + height / 2);
      return width >= 44 && height >= 44 && x >= 0 && y >= 0 && x + width <= innerWidth &&
        y + height <= innerHeight && el.contains(hit) && document.documentElement.scrollWidth <= innerWidth;
    }), `„Belegt“ ohne Scrollen erreichbar · ${bild}`);
    if (bilder) await pg.screenshot({ path: `${bilder}-${bild}.png` });
    return taste;
  };
  const eintragen = async (wdh, pruefePause = false) => {
    const feld = stage.locator(".set-active").getByLabel("Wiederholungen", { exact: true });
    await feld.fill(wdh);
    await feld.press("Enter");
    await pause.waitFor();
    assert.equal(await button(stage, "Gerät belegt").count(), 0);
    await button(pause, "2").click();
    if (pruefePause) {
      const vorher = await stand();
      await (await belegt(pause, "pause")).tap();
      await dialog.getByText("Beinpresse", { exact: true }).waitFor();
      await button(dialog, "Hier bleiben").tap();
      await dialog.waitFor({ state: "hidden" });
      assert.deepEqual(await stand(), vorher);
      console.log("OK   „Belegt“ in der Pause, Vorschau abbrechen ohne Änderung an Uhr oder Sätzen");
      await button(pause, "Gerät belegt").tap();
      await button(dialog, "Reihenfolge ändern").tap();
      await dialog.waitFor({ state: "hidden" });
      await kopf(/Beinpresse/);
      await pause.locator("#pause-ziel").getByText(/Beinpresse/).waitFor();
      const verschoben = await stand();
      assert.equal(verschoben.rest.endsAt, vorher.rest.endsAt);
      assert.equal(verschoben.rest.itemId, "m0");
      assert.deepEqual(verschoben.entries, vorher.entries);
      assert.equal(await button(pause, "Nächster Satz schwerer").count(), 0);
      await button(pg, "Rückgängig").tap();
      await kopf(/Brustpresse/);
      const zurueck = await stand();
      assert.equal(zurueck.rest.endsAt, vorher.rest.endsAt);
      assert.deepEqual(zurueck.entries, vorher.entries);
      assert.deepEqual(zurueck.session.items, vorher.session.items);
      console.log("OK   Belegt in der Pause ändert die Vorschau, Rückgängig erhält Uhr und Sätze");
    }
    await button(pause, "Pause beenden").click();
    await pause.waitFor({ state: "hidden" });
  };

  await pg.goto(base + "/workout");
  await kopf(/Brustpresse/);
  await pg.evaluate(() => document.fonts.ready.then(() => undefined));
  await belegt(stage, "start");
  await pg.setViewportSize({ width: 320, height: 568 });
  await belegt(stage, "klein");
  await eintragen("10", true);
  const vorher = await stand();
  assert.equal(vorher.entries.m0[1].rir, 2);
  await (await belegt(stage, "nach-satz")).tap();
  await dialog.getByText("Beinpresse", { exact: true }).waitFor();
  assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth));
  await button(dialog, "Hier bleiben").click();
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(await stand(), vorher);
  await button(stage, "Gerät belegt").tap();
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
  console.log(
    "OK   Nach Reload zurück am ersten offenen Satz, mit gleicher Last und ohne Doppeleintrag",
  );
  await stage.getByRole("button", { name: /Nächste Übung.*Butterfly/ }).tap();
  await kopf(/Butterfly/);
  const letzte = await stand();
  await (await belegt(stage, "letztes-geraet")).tap();
  await button(dialog, "Übung tauschen").tap();
  await pg.getByRole("dialog", { name: "Übung wählen" }).waitFor();
  await pg.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(await stand(), letzte);
  console.log("OK   Auch am letzten freien Platz bleibt „Belegt“ erreichbar und bietet Übungstausch");
  assert.deepEqual(fehler, []);
  await ctx.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
