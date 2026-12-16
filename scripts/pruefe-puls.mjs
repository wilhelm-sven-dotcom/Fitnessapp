/** Kleines Handy, synthetische Uhrenwerte und lokaler Bluetooth-Testadapter.
 * Die Seite darf ausschließlich statische App-Dateien lesen. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { starteServer } from "./lib/testdaten.mjs";

const extern = process.env.PW_PULS_BASE;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3357);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);
const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp"],
  nurGeraete: true, nurLifeFitness: true, studioHanteln: false,
};
const settings = {
  onboarded: true, splash: "aus", theme: "light", benchMigrated: true, themeMigratedM72: true,
  aiPlanning: false, coachLive: false, voiceCues: false, autoregOn: false,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: false,
};
const beginn = new Date("2026-03-19T13:00:00Z");
const today = {
  id: "pulstest", date: "2026-03-19", source: "manuell", edited: true,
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
    viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true, locale: "de-DE",
    timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  const fehler = [];
  await ctx.routeWebSocket("**/*", ws => ws.close());
  await ctx.route("**/*", async route => {
    const req = route.request(), ziel = new URL(req.url());
    if (/"(bpm|atmung|puls)"|pulstestwert/i.test(req.url() + (req.postData() ?? ""))) fehler.push("Messwert im Netz");
    if (ziel.origin !== url.origin || !["GET", "HEAD"].includes(req.method()) ||
        ziel.pathname.startsWith("/api/")) return route.abort();
    const headers = await req.allHeaders();
    delete headers.cookie;
    delete headers.authorization;
    return route.continue({ headers });
  });
  await ctx.addInitScript(({ origin, daten }) => {
    if (window !== window.top || location.origin !== origin) return;
    Object.defineProperty(navigator, "bluetooth", { configurable: true, value: undefined });
    Object.defineProperty(navigator, "onLine", { get: () => false });
    if (!localStorage.getItem("wilhelm-training-settings")) {
      for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
    }
  }, { origin: url.origin, daten: { equip: ort.equip, settings, gyms: [ort], today, active } });
  const pg = await ctx.newPage();
  pg.on("pageerror", e => fehler.push(e.message));
  pg.setDefaultTimeout(20000);
  const zeit = (sek) => pg.clock.setFixedTime(new Date(beginn.getTime() + sek * 1000));
  const pausendaten = () => pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")).rest);
  const auf = button(pg, "Puls und Erholung");
  const dialog = pg.getByRole("dialog", { name: "Puls & Erholung" });
  const plus = button(dialog, "+30 s Pause");
  const pausenuhr = pg.getByRole("region", { name: "Satzpause" });
  const uhr = dialog.getByLabel("Puls von der Uhr", { exact: true });
  const eingabe = async bpm => {
    await uhr.fill(String(bpm));
    await button(dialog, "Übernehmen").tap();
    await dialog.getByText(String(bpm), { exact: true }).waitFor();
  };
  await zeit(0);
  await pg.goto(url.origin + "/workout");
  await auf.tap();
  await uhr.waitFor();
  assert.equal(await plus.count(), 0);
  assert.equal(await button(dialog, "Pulssensor verbinden").count(), 0);
  await button(dialog, "Puls & Erholung schließen").tap();
  const reps = pg.locator(".set-active").getByLabel("Wiederholungen", { exact: true });
  await reps.fill("10");
  await reps.press("Enter");
  await pausenuhr.waitFor();
  await pg.waitForFunction(() => !!JSON.parse(localStorage.getItem("wilhelm-training-active"))?.rest);
  const vorher = await pausendaten();
  await auf.tap();
  await uhr.fill("999");
  assert.ok(await button(dialog, "Übernehmen").isDisabled());
  await eingabe(146);
  await zeit(22);
  await eingabe(117);
  await button(dialog, "Ruhig").tap();
  await dialog.getByText(/sinkender Puls/).waitFor();
  assert.match(await dialog.innerText(), /146 → 117/);
  assert.deepEqual(await pausendaten(), vorher);
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
  const box = await plus.boundingBox();
  assert.ok(box && box.y + box.height <= 568.5 && box.height >= 44 && box.x >= 0);
  if (process.env.PW_PULS_BILD) await pg.screenshot({path: process.env.PW_PULS_BILD});
  await zeit(vorher.total - 10);
  await button(dialog, "Außer Atem").tap();
  await dialog.getByText(/30 Sekunden mehr/).waitFor();
  await dialog.getByRole("timer").filter({ hasText: "0:10" }).waitFor();
  await plus.tap();
  await dialog.waitFor({ state: "hidden" });
  await pausenuhr.getByText("0:40", { exact: true }).waitFor();
  const nachher = await pausendaten();
  assert.equal(nachher.endsAt, vorher.endsAt + 30_000);
  assert.equal(nachher.total, vorher.total + 30);
  assert.equal(nachher.manuell, true);
  console.log("OK   Uhrenwerte und Atmung bei 320 px, +30 s erst nach Bestätigung");

  await pg.evaluate(() => {
    const kanal = Object.assign(new EventTarget(), {
      async startNotifications() {}, async stopNotifications() { window.stopps += 1; },
    });
    const geraet = Object.assign(new EventTarget(), {
      name: "Pulstestwert",
      gatt: { async connect() { return this; }, disconnect() { window.trennungen += 1; },
        async getPrimaryService() { return { async getCharacteristic() { return kanal; } }; } },
    });
    window.stopps = window.trennungen = window.auswahl = 0;
    window.schlag = bpm => {
      kanal.value = new DataView(new Uint8Array([0,bpm]).buffer);
      kanal.dispatchEvent(new Event("characteristicvaluechanged"));
    };
    Object.defineProperty(navigator, "bluetooth", {
      value: { async requestDevice() { window.auswahl += 1; return geraet; } },
    });
  });
  await auf.tap();
  assert.equal(await pg.evaluate(() => window.auswahl), 0);
  await button(dialog, "Pulssensor verbinden").tap();
  await button(dialog, "Sensor trennen").waitFor();
  await pg.evaluate(() => window.schlag(128));
  await dialog.getByText("128", { exact: true }).waitFor();
  await zeit(vorher.total + 1);
  await dialog.getByText(/Warte auf einen aktuellen Messwert/).waitFor();
  await button(dialog, "Sensor trennen").tap();
  assert.deepEqual(await pg.evaluate(() => [window.auswahl, window.stopps, window.trennungen]), [1,1,1]);
  await pg.evaluate(() => window.schlag(139));
  await uhr.waitFor();
  assert.doesNotMatch(await dialog.innerText(), /139/);
  assert.doesNotMatch(await pg.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
    /pulstestwert|\\"(bpm|atmung|puls)\\"/i);
  assert.deepEqual(fehler, []);
  console.log("OK   Testadapter nur nach Tippen, alter Puls verfällt, keine Messwerte im Trainingsspeicher");
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
