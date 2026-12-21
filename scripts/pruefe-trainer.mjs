/**
 * Mobiler Durchlauf mit drei Monaten Beispieldaten und einer kurzen Einheit.
 * Nach npm run build mit node scripts/pruefe-trainer.mjs ausführen.
 * PW_TRAINER_BASE prüft optional eine bestehende Veröffentlichung. Nur
 * öffentliche Seiten laden, die Testdaten bleiben im flüchtigen Browserprofil.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { starteServer, S } from "./lib/testdaten.mjs";

const { LIB } = require("../lib/exercises.ts", import.meta.url);
const { muscleOf } = require("../lib/volume.ts", import.meta.url);
const katalog = new Map(LIB.map((e) => [e.id, e]));
const beine = new Set(["quads", "hamstrings", "glutes", "adductors", "calves"]);
const belastetBeine = (id) => {
  const { primary, secondary } = muscleOf(katalog.get(id));
  return beine.has(primary) || beine.has(secondary);
};

// Montag, keine Einträge in der laufenden Woche. Davor elf Wochen lang
// montags und donnerstags trainiert, die letzte Einheit liegt vier Tage zurück.
const jetzt = new Date("2026-03-23T12:00:00Z");
const ort = { id: "gym_studio", name: "Teststudio", nurGeraete: true, nurLifeFitness: true };
const uebung = (id, kg) => ({
  id, name: katalog.get(id).name, unit: "Wdh", sets: Array.from({ length: 3 }, () => S(kg, 10, 2)),
});
const log = Array.from({ length: 11 }, (_, i) =>
  [7, 4].map((tag) => ({
    date: new Date(jetzt.getTime() - (tag + (10 - i) * 7) * 86400000).toISOString(),
    dayKey: "today", dayName: "Ganzkörper", focus: "Kraft", ortId: ort.id, ort: ort.name,
    readiness: { sleep: 3, energy: 3, back: 2, score: 0.8 },
    exercises: [uebung("chest_press_machine", 35), uebung("leg_press", 60 + 2.5 * i)],
  })),
).flat();

const extern = process.env.PW_TRAINER_BASE;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3272);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);
const button = (el, name) => el.getByRole("button", { name, exact: true });
const lesen = (pg, key) =>
  pg.evaluate((k) => JSON.parse(localStorage.getItem("wilhelm-training-" + k)), key);
const planIds = (pg) =>
  pg.locator("[data-exercise-id]").evaluateAll((els) => els.map((e) => e.dataset.exerciseId));

async function mitProfil(browser, equip, dauer, einheiten, test) {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 }, locale: "de-DE", timezoneId: "Europe/Berlin",
    reducedMotion: "reduce", serviceWorkers: "block",
  });
  try {
    await ctx.routeWebSocket("**/*", (ws) => ws.close());
    await ctx.route("**/*", async (route) => {
      const req = route.request();
      const ziel = new URL(req.url());
      if (ziel.origin !== url.origin || !["GET", "HEAD"].includes(req.method()) ||
          ziel.pathname.startsWith("/api/")) return route.abort();
      const headers = await req.allHeaders();
      delete headers.cookie;
      delete headers.authorization;
      return route.continue({ headers });
    });
    const settings = {
      timeBudgetMin: dauer, autoregOn: true, aiPlanning: false, coachLive: false, theme: "light",
      onboarded: true, splash: "aus", benchMigrated: true, themeMigratedM72: true,
      orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: false,
    };
    await ctx.addInitScript(({ origin, daten }) => {
      if (window !== window.top || location.origin !== origin || localStorage.getItem("wilhelm-training-settings")) return;
      for (const [k, v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
    }, { origin: url.origin, daten: { equip, gyms: [{ ...ort, equip }], settings, log: einheiten } });
    const pg = await ctx.newPage();
    const fehler = [];
    pg.on("pageerror", (e) => fehler.push(e.message));
    pg.setDefaultTimeout(extern ? 22000 : 10000);
    await pg.clock.setFixedTime(jetzt);
    await pg.goto(url.origin + "/");
    await pg.getByTestId("heute-bestand").waitFor();
    await test(pg);
    assert.deepEqual(await lesen(pg, "log"), einheiten, "Der gespeicherte Verlauf bleibt unverändert");
    assert.deepEqual(fehler, [], "Fehler beim Rendern");
  } finally {
    await ctx.close();
  }
}

async function verlauf(pg) {
  const woche = pg.getByRole("region", { name: "Diese Woche" });
  await woche.getByText("0 von 2 Krafttagen").waitFor();
  assert.equal(await button(pg, "Entlastungswoche starten").count(), 0);
  const hinweis = pg.getByRole("region", { name: "Dein nächster Schritt" });
  await hinweis.getByText(/Brustpresse/).waitFor();
  assert.match(await hinweis.innerText(), /eine saubere Wiederholung mehr/);
  await hinweis.getByText("Trainingstage vergleichen").click();
  const zeilen = hinweis.locator("tbody tr");
  assert.ok((await zeilen.count()) >= 4, "Mindestens vier vergleichbare Tage");
  assert.match(await hinweis.innerText(), /35 kg/);
  assert.deepEqual(await zeilen.last().locator("td").allTextContents(), ["10", "2"]);
  console.log("OK   Zwei Krafttage pro Woche und Stillstand an der Brustpresse mit Reserve");

  assert.ok((await planIds(pg)).some(belastetBeine), "Der Ausgangsplan enthält Beinübungen");
  await button(pg, "Muskelerholung").click();
  const wahl = pg.getByRole("dialog", { name: "Muskelerholung" });
  await button(wahl, "Beine schonen").click();
  await button(wahl, "Heutigen Plan aktualisieren").click();
  await wahl.waitFor({ state: "hidden" });
  for (const neu of [false, true]) {
    if (neu) await pg.reload();
    await pg.getByTestId("muskel-erholung").filter({ hasText: /Beine/ }).waitFor();
    await pg.getByTestId("heute-bestand").waitFor();
    const ids = await planIds(pg);
    assert.ok(ids.includes("row_machine") || ids.includes("chest_press_machine"), "Oberkörper im Plan");
    assert.deepEqual(ids.filter(belastetBeine), [], "Keine Beinbelastung im Plan");
  }
  console.log("OK   Beine geschont, Oberkörper im Plan, Wahl bleibt nach dem Neuladen");

  await pg.goto(url.origin + "/fortschritt");
  await button(pg, "Monatscheck öffnen").click();
  const check = pg.getByRole("dialog", { name: "Dein Monatscheck" });
  const monat = check.getByLabel("Monat wählen").locator("option:checked");
  for (const [i, name] of ["März", "Februar", "Januar"].entries()) {
    if (i) await button(check, "Vorheriger Monat").click();
    assert.match(await monat.textContent(), new RegExp(name + " 2026"));
    const plus = await check.locator("section").filter({ hasText: "Das läuft gut" }).innerText();
    assert.match(plus, /Beinpresse/);
    assert.match(plus, i ? /\+7,5 kg/ : /\+5 kg/);
    const stagnation = check.locator("section").filter({ hasText: "Stillstand lösen" });
    assert.match(await stagnation.innerText(), /Brustpresse/);
  }
  assert.ok(await button(check, "Vorheriger Monat").isDisabled());
  await button(check, "Nächster Monat").click();
  assert.match(await monat.textContent(), /Februar 2026/);
  console.log("OK   Drei Monatschecks zeigen steigende Last an der Beinpresse und stabile Brustpresse");
}

async function kurzplan(pg) {
  const vorschlag = pg.getByTestId("supersatz-vorschlag");
  await vorschlag.waitFor();
  const warum = vorschlag.getByText("Warum abwechseln?", { exact: true });
  await warum.click();
  const studie = vorschlag.getByRole("link", { name: /Studienübersicht/ });
  assert.equal(await studie.getAttribute("href"), "https://pubmed.ncbi.nlm.nih.gov/39903375/");
  await warum.click();
  assert.equal((await lesen(pg, "today")).supersatz, undefined);
  await button(pg, "Supersatz aktivieren").click();
  await button(pg, "Supersatz beenden").waitFor();
  const plan = await lesen(pg, "today");
  assert.deepEqual(plan.supersatz.map((id) => plan.items.find((it) => it.id === id).exerciseId),
    ["chest_press_machine", "row_machine"]);
  await pg.getByTestId("start").click();
  await button(pg, "Überspringen").click();
  await pg.getByLabel("Aufwärmen beenden").click();
  await pg.getByRole("button", { name: /^Gerät belegt · Brustpresse/ }).waitFor();
  await pg.getByRole("button", { name: /^Gerät belegt · Rudermaschine/ }).waitFor();
  await button(pg, "Beide Übungen bereit").click();
  const status = pg.getByTestId("supersatz-aktiv");
  const stage = pg.getByTestId("stage-order");
  const pause = pg.getByRole("region", { name: "Satzpause" });
  const satz = async (name, kg, wdh, reserve, zeit) => {
    await stage.getByRole("heading", { name }).waitFor();
    const eingabe = stage.locator(".set-active");
    await eingabe.getByLabel("Gewicht in kg", { exact: true }).fill(kg);
    const feld = eingabe.getByLabel("Wiederholungen", { exact: true });
    await feld.fill(wdh);
    await feld.press("Enter");
    await pause.getByText("von " + zeit, { exact: true }).waitFor();
    await button(pause, reserve).click();
    await button(pause, "Gerät belegt").waitFor();
    assert.equal(await pause.getByRole("button", { name: "Nächster Satz schwerer" }).count(), 0);
    await button(pause, "Wechseln").click();
  };
  await satz(/Brustpresse/, "35", "10", "2", "0:30");
  await satz(/Rudermaschine/, "40", "9", "1", "2:00");
  await stage.getByRole("heading", { name: /Brustpresse/ }).waitFor();
  await pg.reload();
  await button(status, "Getrennt weiter").click();
  await status.waitFor({ state: "hidden" });
  const aktiv = await lesen(pg, "active");
  assert.ok(!aktiv.session.supersatz);
  const protokoll = plan.supersatz.map((id) => aktiv.entries[id]
    .filter((s) => !s.warmup && s.reps).map((s) => [s.weight, s.reps, s.rir]));
  assert.deepEqual(protokoll, [[["35", "10", 2]], [["40", "9", 1]]]);
  console.log("OK   Freiwilliger Supersatz A → B → A mit Pause, Neuladen und Ausstieg ohne Satzverlust");
}

let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const paar = ["lf:ss-cp", "lf:ss-rw", "lf:ss-ab"];
  await mitProfil(browser, [...paar, "lf:ss-lp", "lf:ss-slc", "lf:ss-sp", "lf:ss-pd"], 45, log, verlauf);
  await mitProfil(browser, paar, 30, [], kurzplan);
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
