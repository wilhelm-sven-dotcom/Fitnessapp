/**
 * Laufband nach dem Krafttraining mit einer Uhr über das Neuladen hinweg.
 * Optional PW_LAUFBAND_BASE und PW_LAUFBAND_BILDER=1 für /tmp/atlas-laufband.png.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { S, starteServer } from "./lib/testdaten.mjs";

const extern = process.env.PW_LAUFBAND_BASE;
const { server, base } = extern ? { base: new URL(extern).origin } : await starteServer(spawn, 3365);
// Das Laufband gehört absichtlich nicht zur dauerhaften Studioauswahl.
const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp", "lf:ss-lp"],
  nurGeraete: true, nurLifeFitness: true, studioHanteln: true, lifeFitnessWeightStep: 2.5,
};
const settings = {
  onboarded: true, theme: "light", splash: "aus", benchMigrated: true, themeMigratedM72: true,
  activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: true, orteM1: true, geraeteM1: true,
  aiPlanning: false, coachLive: false, voiceCues: false, autoregOn: false,
};
const heute = {
  id: "lauf-nach-kraft", date: "2026-03-19", source: "manuell", edited: true, variant: "normal",
  schemaVersion: 1, name: "Studio", focus: "Kraft", briefing: "", createdAt: "2026-03-19T12:30:00.000Z",
  items: [
    { id: "p", exerciseId: "chest_press_machine", sets: 2, repLow: 8, repHigh: 12, why: "", intro: "" },
    { id: "b", exerciseId: "leg_press", sets: 2, repLow: 8, repHigh: 12, why: "", intro: "" },
  ],
};
const aktiv = {
  session: heute, phase: "finish", schemaVersion: 1, currentIndex: 1,
  startedAt: heute.createdAt, backSafe: false, backTraffic: "green", note: "Heute kontrolliert trainiert.",
  rueckenStabi: [{ id: "deadbug", proSeite: 3 }, { id: "birddog", proSeite: 4 }],
  entries: {
    p: [{ weight: "20", reps: "5", warmup: true }, S(45, 12), S(45, 11, 1)],
    b: [S(95, 10), S(95, 9)],
  },
};

let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "de-DE",
    timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", ws => ws.close());
  await ctx.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== base || !["GET", "HEAD"].includes(req.method()) || url.pathname.startsWith("/api/"))
      return route.abort();
    const headers = await req.allHeaders();
    delete headers.cookie;
    delete headers.authorization;
    return route.continue({ headers });
  });
  await ctx.addInitScript(({ origin, daten }) => {
    if (window !== window.top || location.origin !== origin || localStorage.getItem("wilhelm-training-settings"))
      return;
    for (const [k, v] of Object.entries(daten))
      localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { origin: base, daten: { equip: ort.equip, settings, gyms: [ort], today: heute, active: aktiv } });

  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  pg.setDefaultTimeout(20000);
  const lies = key => pg.evaluate(k => JSON.parse(localStorage.getItem("wilhelm-training-" + k)), key);
  const zeit = sek => pg.clock.setFixedTime(new Date(Date.parse("2026-03-19T13:00:00Z") + sek * 1000));
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const neu = button(pg, "Laufband hinzufügen");
  const aendern = button(pg, "Lauf bearbeiten");
  const dialog = pg.getByRole("dialog", { name: "Laufband", exact: true });
  const dauer = dialog.getByLabel("Dauer in Minuten", { exact: true });
  const km = dialog.getByLabel("Strecke in km", { exact: true });
  const eintragen = button(dialog, "Lauf eintragen");
  const stopp = button(dialog, "Stoppuhr anhalten");
  const undo = button(pg, "Rückgängig");
  const unveraendert = stand => {
    assert.equal(stand.note, aktiv.note);
    assert.equal(stand.backTraffic, aktiv.backTraffic);
    assert.deepEqual(stand.rueckenStabi, aktiv.rueckenStabi);
    for (const { id, exerciseId } of heute.items) {
      const saetze = stand.entries ? stand.entries[id] : stand.exercises.find(ex => ex.id === exerciseId)?.sets;
      assert.deepEqual(saetze, aktiv.entries[id]);
    }
  };
  await zeit(0);
  await pg.goto(base + "/workout");
  await neu.tap();
  await button(dialog, "15 Min").tap();
  assert.equal(await dauer.inputValue(), "15");
  await eintragen.tap();
  await aendern.waitFor();
  await undo.tap();
  await neu.waitFor();
  const zurueck = await lies("active");
  assert.deepEqual(zurueck.session.items, heute.items);
  assert.deepEqual(zurueck.entries, aktiv.entries);
  unveraendert(zurueck);
  console.log("OK   Lauf ohne Streckenangabe zurückgenommen. Kraftsätze und Abschluss bleiben erhalten.");

  await neu.tap();
  await button(dialog, "Stoppuhr starten").tap();
  await stopp.waitFor();
  await zeit(7 * 60);
  await pg.reload();
  await stopp.waitFor();
  await stopp.tap();
  assert.equal(await dauer.inputValue(), "7");
  await zeit(8 * 60);
  await button(dialog, "Stoppuhr starten").tap();
  await stopp.waitFor();
  assert.equal(await dauer.inputValue(), "10", "Beim Fortsetzen bleibt das ursprüngliche Ziel erhalten");
  assert.match(await dialog.getByRole("timer", { name: "Noch" }).innerText(), /3:00/);
  await zeit(14 * 60 + 45);
  await stopp.tap();
  assert.equal(await dauer.inputValue(), "14", "13 Minuten und 45 Sekunden über das Neuladen hinweg");
  await dauer.fill("15");
  await km.fill((await km.getAttribute("type")) === "number" ? "2.5" : "2,5");
  await km.blur();
  await pg.evaluate(() => document.fonts.ready.then(() => undefined));
  assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Kein horizontales Scrollen");
  if (process.env.PW_LAUFBAND_BILDER)
    await pg.screenshot({ path: "/tmp/atlas-laufband.png", animations: "disabled" });
  await eintragen.tap();
  await aendern.waitFor();
  console.log("OK   Stoppuhr übersteht Neuladen und die gemessene Dauer lässt sich korrigieren.");

  await pg.reload();
  await aendern.waitFor();
  unveraendert(await lies("active"));
  await button(pg, "Beenden & speichern").tap();
  await pg.waitForFunction(() => localStorage.getItem("wilhelm-training-active") == null);
  const log = await lies("log");
  assert.equal(log.length, 1);
  unveraendert(log[0]);
  assert.equal(log[0].date, heute.createdAt);
  assert.equal(log[0].exercises.length, 3);
  const lauf = log[0].exercises.at(-1);
  assert.equal(lauf.id, "block_c_lauf");
  assert.deepEqual(lauf.sets, [{ weight: "", reps: "15", streckeM: 2500 }]);
  assert.deepEqual((await lies("gyms")).find(g => g.id === ort.id)?.equip, ort.equip);
  assert.deepEqual(await lies("equip"), ort.equip);
  assert.deepEqual(fehler, []);
  console.log("OK   Eine Einheit mit Krafttraining, Rücken-Stabi und 2,5 km in 15 Minuten, Studio unverändert.");
  await ctx.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
