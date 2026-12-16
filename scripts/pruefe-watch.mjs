/** Optionale Prüfung einer bereitgestellten Installation mit aktivem Supabase
 * Realtime. Ein synthetischer Satz an den eigenen, neu erzeugten Empfangskanal.
 * Keine Konten, Nutzerprofile, Messdaten oder synchronisierten Einträge. */
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL(process.env.PW_WATCH_BASE);
assert.ok(url.protocol === "https:" && !url.username && !url.password);
const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp"],
  nurGeraete: true, nurLifeFitness: true, studioHanteln: false,
};
const settings = {
  onboarded: true, splash: "aus", theme: "light", benchMigrated: true, themeMigratedM72: true,
  aiPlanning: false, coachLive: false, voiceCues: false, autoregOn: false,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: false,
};
const start = new Date();
const today = {
  id: "uhrtest", date: new Intl.DateTimeFormat("sv-SE", {timeZone: "Europe/Berlin"}).format(start),
  source: "manuell", edited: true, variant: "normal", schemaVersion: 1, name: "Test", focus: "Kraft",
  briefing: "", createdAt: start.toISOString(),
  items: [{ id: "p", exerciseId: "chest_press_machine", sets: 2, repLow: 8, repHigh: 12, why: "", intro: "" }],
};
const active = {
  session: today, phase: "exercise", schemaVersion: 1, currentIndex: 0,
  startedAt: today.createdAt, backSafe: false,
  entries: { p: [{ weight: "50", reps: "" }, { weight: "50", reps: "" }] },
};
const button = (el, name) => el.getByRole("button", { name, exact: true });
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
try {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, locale: "de-DE",
    timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  const errors = [];
  let testsatz;
  await ctx.route("**/*", async route => {
    const req = route.request(), ziel = new URL(req.url());
    if (testsatz && req.url() === url.origin + "/api/watch-satz" && req.method() === "POST" && req.postData() === testsatz) {
      testsatz = undefined;
      return route.continue();
    }
    if (ziel.origin !== url.origin || !["GET", "HEAD"].includes(req.method()) || ziel.pathname.startsWith("/api/"))
      return route.abort();
    const headers = await req.allHeaders();
    delete headers.cookie;
    delete headers.authorization;
    return route.continue({ headers });
  });
  await ctx.addInitScript(({ origin, daten }) => {
    if (window !== window.top || location.origin !== origin || localStorage.getItem("wilhelm-training-settings")) return;
    for (const [k,v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { origin: url.origin, daten: { equip: ort.equip, settings, gyms: [ort], today, active } });
  const pg = await ctx.newPage();
  pg.on("pageerror", e => errors.push(e.name));
  pg.setDefaultTimeout(20000);
  await pg.goto(url.origin + "/workout");
  const diktat = button(pg,"Satz diktieren");
  const dialog = pg.getByRole("dialog");
  const einrichtung = dialog.locator("summary").filter({hasText:"Satz von der Apple Watch"});
  await diktat.tap();
  await einrichtung.tap();
  assert.equal(await pg.evaluate(() => localStorage.getItem("wilhelm-training-watch-code")), null);
  await button(dialog,"Watch-Empfang einrichten").tap();
  await dialog.getByText("Empfang bereit.", {exact:true}).waitFor();
  console.log("OK   Kopplung erst nach Aktivierung, Empfang bereit");
  const code = await pg.evaluate(() => localStorage.getItem("wilhelm-training-watch-code"));
  assert.ok(/^[a-f0-9]{48}$/.test(code));
  await pg.keyboard.press("Escape");
  await dialog.waitFor({state:"hidden"});
  testsatz = JSON.stringify({ code, satz: "10 Wiederholungen mit 47,5 Kilo" });
  const status = await pg.evaluate(async body => (await fetch("/api/watch-satz", {
    method: "POST", credentials: "omit", redirect: "error", body, headers: { "Content-Type": "application/json" },
  })).status, testsatz);
  assert.equal(status, 202);
  await pg.getByRole("dialog",{name:"Satz von der Uhr"}).waitFor();
  const lesen = () => pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")));
  assert.equal((await lesen()).entries.p[0].reps, "");
  assert.match(await dialog.innerText(), /10 Wdh · 47,5 kg/);
  if (process.env.PW_WATCH_BILD) await pg.screenshot({path: process.env.PW_WATCH_BILD});
  await button(dialog, "Satz bestätigen und eintragen").tap();
  const pause = pg.getByRole("region", {name:"Satzpause"});
  await pause.waitFor();
  await pg.waitForFunction(() => !!JSON.parse(localStorage.getItem("wilhelm-training-active")).rest);
  assert.deepEqual((await lesen()).entries.p.map(x => x.reps), ["10", ""]);
  assert.equal((await lesen()).entries.p[0].weight, "47.5");
  console.log("OK   Ein Realtime-Vorschlag, erst nach Bestätigung gespeichert, Satzpause aktiv");
  await button(pause,"Pause beenden").tap();
  await diktat.tap();
  await einrichtung.tap();
  await button(dialog,"Empfang beenden und Code löschen").tap();
  await button(dialog,"Watch-Empfang einrichten").waitFor();
  assert.ok(!JSON.stringify(await pg.evaluate(() => [localStorage,sessionStorage])).includes(code));
  assert.deepEqual(errors,[]);
  console.log("OK   Empfang beendet, Code entfernt");
} finally {
  await browser.close();
}
