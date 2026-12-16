/** Mobile Satzpause und Zeitübung mit Testdaten. Die Navigation zu
 * Kurzbefehlen wird vor dem Start eines externen Programms abgefangen. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium, devices } from "playwright";
import { starteServer } from "./lib/testdaten.mjs";

const extern = process.env.PW_SYSTEMTIMER_BASE;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3358);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);
const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp", "lf:symbio-runner"],
  nurGeraete: true, nurLifeFitness: true, studioHanteln: false,
};
const settings = {
  onboarded: true, splash: "aus", theme: "light", benchMigrated: true, themeMigratedM72: true,
  aiPlanning: false, coachLive: false, voiceCues: false, autoregOn: false,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: false,
};
const beginn = new Date("2026-03-19T13:00:00Z");
const today = {
  id: "timertest", date: "2026-03-19", source: "manuell", edited: true,
  variant: "normal", schemaVersion: 1, name: "Pausentest", focus: "Training",
  briefing: "", createdAt: beginn.toISOString(),
  items: [{ id: "p", exerciseId: "chest_press_machine", sets: 2, repLow: 8, repHigh: 12, why: "", intro: "" }],
};
const active = {
  session: today, phase: "exercise", schemaVersion: 1, currentIndex: 0,
  startedAt: beginn.toISOString(), backSafe: false,
  entries: { p: [{ weight: "50", reps: "" }, { weight: "50", reps: "" }] },
};
const button = (el, name) => el.getByRole("button", { name, exact: true });
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    ...devices["iPhone 13"], viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, locale: "de-DE",
    timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  const fehler = [];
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
    if (window !== window.top || location.origin !== origin) return;
    window.aufrufe = [];
    window.navigation.addEventListener("navigate", event => {
      if (!event.destination.url.startsWith("shortcuts:")) return;
      event.preventDefault();
      window.aufrufe.push(event.destination.url);
    });
    Object.defineProperty(navigator, "onLine", { get: () => false });
    if (!localStorage.getItem("wilhelm-training-settings")) {
      for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
    }
  }, { origin: url.origin, daten: { equip: ort.equip, settings, gyms: [ort], today, active } });
  const pg = await ctx.newPage();
  pg.on("pageerror", e => fehler.push(e.message));
  pg.setDefaultTimeout(20000);
  const zeit = ms => pg.clock.setFixedTime(new Date(ms));
  const pausendaten = () => pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")).rest);
  const aufrufe = () => pg.evaluate(() => window.aufrufe);
  const link = sek => "shortcuts://run-shortcut?name=Spotter%20Timer&input=text&text=" + sek;
  const pause = pg.getByRole("region", { name: "Satzpause" });
  const auf = button(pause, "Pausentimer und Sperrbildschirm");
  const dialog = pg.getByRole("dialog", { name: "Pausentimer" });
  const starten = button(dialog, "Kurzbefehl öffnen");
  const zu = button(dialog, "Pausentimer schließen");
  await zeit(beginn.getTime());
  await pg.goto(url.origin + "/workout");
  const reps = pg.locator(".set-active").getByLabel("Wiederholungen", { exact: true });
  await reps.fill("10");
  await reps.press("Enter");
  await auf.waitFor();
  await pg.waitForFunction(() => !!JSON.parse(localStorage.getItem("wilhelm-training-active"))?.rest);
  const alt = await pausendaten();
  await auf.tap();
  await zeit(alt.endsAt - 17_950);
  await dialog.getByText("Noch 0:18", { exact: true }).waitFor();
  const zielUhrzeit = new Date(alt.endsAt).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin" });
  await dialog.getByText("Ende " + zielUhrzeit + " Uhr", { exact: true }).waitFor();
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.deepEqual(await aufrufe(), []);
  if (process.env.PW_SYSTEMTIMER_BILD) await pg.screenshot({path: process.env.PW_SYSTEMTIMER_BILD});
  await starten.tap();
  await dialog.getByText(/Prüfe in „Uhr“/).waitFor();
  assert.deepEqual(await aufrufe(), [link(18)]);
  assert.deepEqual(await pausendaten(), alt);
  await zu.tap();
  await dialog.waitFor({state: "hidden"});
  await button(pause, "Pause 15 Sekunden länger").tap();
  await pg.waitForFunction(ende => JSON.parse(localStorage.getItem("wilhelm-training-active")).rest.endsAt === ende,
    alt.endsAt + 15_000);
  await auf.tap();
  await dialog.getByText(/Stoppe den alten Timer/).waitFor();
  await dialog.getByText("Noch 0:33", { exact: true }).waitFor();
  assert.equal(await starten.count(), 0);
  await button(dialog, "Kein Timer in „Uhr“ aktiv").tap();
  assert.deepEqual(await aufrufe(), [link(18)]);
  await starten.tap();
  await dialog.getByText(/Prüfe in „Uhr“/).waitFor();
  assert.deepEqual(await aufrufe(), [link(18), link(33)]);
  console.log("OK   Bei 320 px nur Restsekunden übergeben, Änderung vor zweitem Start bestätigt");

  // Unmittelbar nach Entsperren kann das DOM noch die letzte Restzeit tragen.
  await button(dialog, "Kein Timer in „Uhr“ aktiv").tap();
  await starten.evaluate((el, ende) => {
    const vorher = Date.now;
    Date.now = () => ende;
    try { el.click(); } finally { Date.now = vorher; }
  }, alt.endsAt + 15_000);
  await zeit(alt.endsAt + 15_000);
  await dialog.getByText("Zeit abgelaufen", { exact: true }).waitFor();
  assert.equal(await starten.count(), 0);
  assert.deepEqual(await aufrufe(), [link(18), link(33)]);
  console.log("OK   Abgelaufene Pause startet auch bei veralteter Anzeige keinen Timer");

  const lauf = { ...today, id: "zeituebung",
    items: [{ ...today.items[0], exerciseId: "block_c_lauf", sets: 1 }] };
  await pg.evaluate(({ today, active }) => {
    localStorage.setItem("wilhelm-training-today", JSON.stringify(today));
    localStorage.setItem("wilhelm-training-active", JSON.stringify(active));
  }, { today: lauf, active: { ...active, session: lauf, entries: { p: [{ weight: "", reps: "" }] } } });
  await pg.reload();
  await pg.getByLabel("Dauer in Minuten").fill("1");
  await button(pg, "Stoppuhr starten").tap();
  const timer = pg.getByText("Timer für Sperrbildschirm", { exact: true });
  await timer.tap();
  await zeit(alt.endsAt + 25_000);
  await pg.getByText("Noch 0:50", { exact: true }).waitFor();
  assert.deepEqual(await aufrufe(), []);
  await button(pg, "Kurzbefehl öffnen").tap();
  await pg.getByText(/Prüfe in „Uhr“/).waitFor();
  assert.deepEqual(await aufrufe(), [link(50)]);
  await button(pg, "Stoppuhr anhalten").tap();
  await timer.waitFor({ state: "hidden" });
  assert.deepEqual(fehler, []);
  console.log("OK   Beim Zeitgerät nur die verbleibenden 50 Sekunden übergeben");
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
