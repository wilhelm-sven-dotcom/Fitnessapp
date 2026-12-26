/** Mobiler Übungstausch. PW_TAUSCH_BILDER=1 schreibt /tmp/atlas-{tausch,alle}.png. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { starteServer } from "./lib/testdaten.mjs";

const { LIB, STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const { LIFE_FITNESS, katalogNr, modellBild } = require("../lib/life-fitness.ts", import.meta.url);
const { ortSignatur } = require("../lib/orte.ts", import.meta.url);
const { muscleOf } = require("../lib/volume.ts", import.meta.url);
const extern = process.env.PW_TAUSCH_BASE;
const bilder = process.env.PW_TAUSCH_BILDER;
const fremd = LIFE_FITNESS.find((m) => m.code === "OP-CP");
assert.ok(fremd && !equip.includes(fremd.key));
const nummer = katalogNr(fremd);
const foto = `img[src="${modellBild(fremd)}"]`;
const brust = LIB.find((e) => e.id === "chest_press_machine");
const ort = {
  id: "gym_studio", name: "Teststudio", equip,
  nurGeraete: true, nurLifeFitness: true, studioHanteln: true,
};
const settings = {
  onboarded: true, benchMigrated: true, themeMigratedM72: true, theme: "light",
  splash: "aus", autoregOn: false, aiPlanning: false, coachLive: false, voiceCues: false,
  timeBudgetMin: 45, orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id,
  studioHanteln: true,
};
const zeit = new Date("2026-03-19T13:00:00Z");
const today = {
  id: "test-tausch", date: "2026-03-19", source: "manuell", edited: true, variant: "normal",
  schemaVersion: 1, name: "Studio", focus: "Training", briefing: "", createdAt: zeit.toISOString(),
  ort: { id: ort.id, name: ort.name, sig: ortSignatur(ort) },
  items: [brust.id, "cable_row", "leg_press"].map((exerciseId, i) => ({
    id: "m" + i, exerciseId, sets: 2, repLow: 8, repHigh: 12, why: "", intro: "",
  })),
};
const active = {
  session: today, currentIndex: 0, phase: "exercise", startedAt: zeit.toISOString(),
  backSafe: false, schemaVersion: 1,
  entries: Object.fromEntries(["42.5", "30", "80"].map((weight, i) => [
    "m" + i, [{ weight, reps: "" }, { weight, reps: "" }],
  ])),
};

const { server, base } = extern ? { base: new URL(extern).origin } : await starteServer(spawn, 3362);
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium",
  });
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true,
    locale: "de-DE", timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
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
  await ctx.addInitScript(({ origin, daten }) => {
    if (window !== window.top || location.origin !== origin || localStorage.getItem("wilhelm-training-settings"))
      return;
    for (const [k, v] of Object.entries(daten))
      localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { origin: base, daten: { settings, equip, gyms: [ort], today, active } });

  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", (e) => fehler.push(e.message));
  pg.setDefaultTimeout(15000);
  await pg.clock.setFixedTime(zeit);
  const lesen = (key) => pg.evaluate((k) => JSON.parse(localStorage.getItem("wilhelm-training-" + k)), key);
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const stage = pg.getByTestId("stage-order");
  const kopf = (name) => stage.getByRole("heading", { name, exact: true }).waitFor();
  const picker = pg.getByRole("dialog", { name: "Übung wählen", exact: true });
  const oeffnen = async () => {
    await button(stage, brust.name + " tauschen").tap();
    await picker.waitFor();
    assert.equal(await button(picker, "Mein Studio").getAttribute("aria-pressed"), "true");
  };
  const bild = async (name) => {
    assert.ok(await picker.evaluate((el) => el.scrollWidth <= el.clientWidth));
    if (bilder) await pg.screenshot({ path: `/tmp/atlas-${name}.png`, animations: "disabled" });
  };
  const studioUnveraendert = async () => {
    assert.deepEqual((await lesen("gyms")).find((g) => g.id === ort.id).equip, equip);
    assert.ok(!(await lesen("equip")).includes(fremd.key));
  };

  await pg.goto(base + "/workout");
  await kopf(brust.name);
  await pg.evaluate(() => document.fonts.ready.then(() => undefined));
  const vorher = await lesen("active");
  await oeffnen();
  const tipps = picker.getByTestId("atlas-alternativen");
  await tipps.getByRole("heading", { name: /ATLAS.*Brust/ }).waitFor();
  const namen = await tipps.getByTestId("picker-row-name").allTextContents();
  assert.ok(namen.length > 0);
  for (const name of namen) {
    const ex = LIB.find((e) => e.name === name);
    assert.ok(ex && ex.id !== brust.id && muscleOf(ex).primary === "chest", name);
  }
  await bild("tausch");
  await tipps.getByTestId("picker-row-name").first().tap();
  await kopf(namen[0]);
  assert.equal((await lesen("active")).session.items[0].exerciseId, LIB.find((e) => e.name === namen[0]).id);
  await button(pg, "Rückgängig").tap();
  await kopf(brust.name);
  const zurueck = await lesen("active");
  assert.deepEqual(zurueck.session.items, vorher.session.items);
  assert.deepEqual(zurueck.entries, vorher.entries);
  console.log("OK   ATLAS schlägt Brustübungen vor, Rückgängig stellt Plan und Sätze wieder her");

  await oeffnen();
  const suche = picker.getByLabel("Übung oder Gerät suchen", { exact: true });
  await suche.fill(nummer);
  await picker.getByText("0 Treffer", { exact: true }).waitFor();
  await button(picker, "Alle").tap();
  await picker.getByText("1 Treffer", { exact: true }).waitFor();
  await picker.getByLabel("Muskelgruppe").selectOption("chest");
  await picker.getByLabel("Übungstyp").selectOption("hantel");
  await picker.getByText("0 Treffer", { exact: true }).waitFor();
  await picker.getByLabel("Übungstyp").selectOption("maschine");
  await picker.getByLabel("Gruppieren nach").selectOption("typ");
  await picker.getByRole("heading", { name: /Maschinen/ }).waitFor();
  await suche.fill(`Brust LF1: ${nummer}`);
  const treffer = picker.getByRole("button").filter({ hasText: fremd.label });
  await treffer.getByText("Außerhalb deiner Auswahl", { exact: true }).waitFor();
  await treffer.locator(foto).evaluate((img) => img.decode());
  await bild("alle");
  const einmalig = pg.getByRole("dialog", { name: "Nur für diese Einheit?", exact: true });
  await treffer.tap();
  await button(einmalig, "Abbrechen").tap();
  await einmalig.waitFor({ state: "hidden" });
  assert.deepEqual((await lesen("active")).session.items, vorher.session.items);
  await treffer.tap();
  await button(einmalig, "Nur für diese Einheit").tap();
  await picker.waitFor({ state: "hidden" });
  console.log("OK   LF-Nummer, Typ, Muskel, Abbrechen und ausdrückliche Bestätigung außerhalb des Studios");

  const modellPruefen = async () => {
    await kopf(brust.name);
    await stage.getByText(fremd.label, { exact: true }).first().waitFor();
    await stage.locator(foto).first().evaluate((img) => img.decode());
    const stand = await lesen("active");
    for (const plan of [stand.session, await lesen("today")]) {
      assert.equal(plan.items[0].exerciseId, brust.id);
      assert.equal(plan.items[0].modell, fremd.key);
      assert.deepEqual(plan.items[0].einmalig, { id: brust.id, ortId: ort.id });
      assert.deepEqual(plan.items.slice(1), vorher.session.items.slice(1));
    }
    await studioUnveraendert();
    return stand.entries;
  };
  const saetze = await modellPruefen();
  assert.ok(saetze.m0.every(s => s.weight !== "42.5"), "Kein Startgewicht einer anderen Brustpresse");
  await pg.reload();
  assert.deepEqual(await modellPruefen(), saetze);
  console.log("OK   Anderes Modell derselben Übung bleibt samt Originalfoto, Tagesplan und Sätzen nach Reload erhalten");

  await pg.goto(base + "/uebungen");
  const studio = button(pg, "Mein Studio");
  await studio.waitFor();
  assert.equal(await studio.getAttribute("aria-pressed"), "true");
  await pg.getByLabel("Übung suchen", { exact: true }).fill(nummer);
  await pg.getByText("0 Treffer", { exact: true }).waitFor();
  await button(pg, "Alle Übungen").tap();
  await pg.getByText("1 Treffer", { exact: true }).waitFor();
  await button(pg, "Typ").tap();
  await button(pg.getByRole("dialog", { name: "Übungstyp" }), "Maschinen").tap();
  await pg.getByRole("button").filter({ hasText: fremd.label }).tap();
  const guide = pg.getByRole("dialog", { name: brust.name });
  await guide.locator(foto).first().evaluate((img) => img.decode());
  await pg.keyboard.press("Escape");
  await guide.waitFor({ state: "hidden" });
  await studio.tap();
  await pg.getByText("0 Treffer", { exact: true }).waitFor();
  await studioUnveraendert();
  assert.deepEqual(fehler, []);
  console.log("OK   Übungskatalog zeigt alle Modelle auf Wunsch und verändert die Studioauswahl nicht");
  await ctx.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
