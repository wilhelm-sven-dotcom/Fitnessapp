/** iPhone-Profil mit fiktiver Einheit. Die Navigation zu Kurzbefehlen
 *  wird in Chromium vor dem Aufruf eines externen Programms abgefangen. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { chromium, devices } from "playwright";
import { S, SETTINGS, starteServer } from "./lib/testdaten.mjs";

const date = "2026-03-18T22:37:10.000Z";
const endedAt = "2026-03-18T23:19:41.000Z";
const zeit = { start: date, ende: endedAt, dauerSek: 2551, gerundet: false };
const log = [{
  date, endedAt, durationMin: 43, dayKey: "today", dayName: "Mittwochstraining", focus: "Kraft",
  backTraffic: "green", note: "Privat", exercises: [{
    id: "chest_press_machine", name: "Brustpresse", unit: "Wdh", sets: [S(50, 10)],
  }],
}];
const settings = { ...SETTINGS("light"), aiPlanning: false, coachLive: false };
const { server, base } = await starteServer(spawn, 3342);
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const pg = await browser.newPage({
    ...devices["iPhone 13"], viewport: { width: 320, height: 568 }, locale: "de-DE",
    timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  await pg.routeWebSocket("**/*", ws => ws.close());
  await pg.route("**/*", route => {
    const req = route.request(), url = new URL(req.url());
    if (/dauerSek|Privat/i.test(req.url() + (req.postData() || ""))) fehler.push("Export im Netzwerk");
    if (url.origin !== base || !["GET", "HEAD"].includes(req.method()) || url.pathname.startsWith("/api/"))
      return route.abort();
    return route.continue();
  });
  await pg.addInitScript(({ base, daten }) => {
    if (location.origin !== base || window !== window.top) return;
    if (!localStorage.getItem("wilhelm-training-settings")) {
      for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
    }
    window.aufrufe = [];
    window.navigation.addEventListener("navigate", event => {
      if (!event.destination.url.startsWith("shortcuts:")) return;
      event.preventDefault();
      window.aufrufe.push(event.destination.url);
    });
  }, { base, daten: { settings, log } });
  await pg.clock.setFixedTime(new Date("2026-03-19T13:00:00Z"));
  const button = name => pg.getByRole("button", { name, exact: true });
  const dialog = pg.getByRole("dialog", { name: "Apple Health & Fitness" });
  const oeffnen = async () => {
    await pg.goto(base + "/fortschritt");
    await button("Verlauf").tap();
    await pg.getByRole("button", { name: /Mittwochstraining/ }).tap();
    await button("Apple Health & Fitness").tap();
    await dialog.waitFor();
  };
  await oeffnen();
  assert.match(await dialog.innerText(), /42 Min 31 Sek/);
  assert.match(await dialog.innerText(), /18\.03\.2026.*23:37:10[\s\S]*19\.03\.2026.*00:19:41/);
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.ok(await button("Kurzbefehl starten").isDisabled());
  if (process.env.PW_FITNESS_BILD) await pg.screenshot({ path: process.env.PW_FITNESS_BILD });
  const lade = pg.waitForEvent("download");
  await button("Zeiten als JSON").tap();
  const datei = await lade;
  assert.equal(datei.suggestedFilename(), "spotter-training.json");
  assert.deepEqual(JSON.parse(await readFile(await datei.path(), "utf8")), zeit);
  assert.deepEqual(await pg.evaluate(() => window.aufrufe), []);
  await dialog.getByRole("checkbox").check();
  await button("Kurzbefehl starten").tap();
  const aufrufe = await pg.evaluate(() => window.aufrufe);
  assert.equal(aufrufe.length, 1);
  const ziel = new URL(aufrufe[0]);
  assert.equal(ziel.protocol, "shortcuts:");
  assert.equal(ziel.searchParams.get("name"), "Spotter Training");
  assert.deepEqual(JSON.parse(ziel.searchParams.get("text")), zeit);
  console.log("OK   Datum über Mitternacht, lokaler Export und Kurzbefehl nach Bestätigung bei 320 px");

  await oeffnen();
  await dialog.getByText(/Aufruf bereits versucht/).waitFor();
  assert.ok(await button("Erneut versuchen").isDisabled());
  assert.deepEqual(await pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-log"))), log);
  assert.deepEqual(fehler, []);
  console.log("OK   Warnung vor doppelter Übernahme auch nach Neuladen, Verlauf unverändert");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
