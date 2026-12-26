/**
 * ATLAS im Pausendock auf zwei kleinen Handys. Nur öffentliche App-Dateien
 * laden, jede Größe bekommt ein frisches lokales Profil ohne KI und Sync.
 * Optional PW_FEEDBACK_BASE und PW_FEEDBACK_BILDER (Pfadpräfix für PNGs).
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { starteServer } from "./lib/testdaten.mjs";

const { STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const extern = process.env.PW_FEEDBACK_BASE;
const bilder = process.env.PW_FEEDBACK_BILDER;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3314);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);

const ort = {
  id: "gym_studio",
  name: "Teststudio",
  equip,
  nurGeraete: true,
  nurLifeFitness: true,
  lifeFitnessWeightStep: 2.5,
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
  voiceCues: false,
  orteM1: true,
  geraeteM1: true,
  activeGymId: ort.id,
  nurStudioId: ort.id,
  studioHanteln: true,
};
const jetzt = new Date("2026-03-19T13:00:00Z");
const seit = new Date(jetzt.getTime() - 3 * 60_000).toISOString();
const today = {
  id: "satzfeedback",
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
    { id: "m0", exerciseId: "chest_press_machine", sets: 3, repLow: 8, repHigh: 12, why: "", intro: "" },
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
      { weight: "50", reps: "" },
      { weight: "50", reps: "" },
      { weight: "50", reps: "" },
    ],
  },
};

async function pruefe(browser, width, height) {
  const format = width + "x" + height;
  const ctx = await browser.newContext({
    viewport: { width, height },
    isMobile: true,
    hasTouch: true,
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  const fehler = [];
  await ctx.routeWebSocket("**/*", (ws) => ws.close());
  await ctx.route("**/*", async (route) => {
    const req = route.request();
    const ziel = new URL(req.url());
    if (ziel.pathname === "/api/atlas/set") fehler.push("Unerwartete KI-Anfrage");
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
      if (window !== window.top || location.origin !== origin) return;
      Object.defineProperty(navigator, "onLine", { get: () => false });
      if (localStorage.getItem("wilhelm-training-settings")) return;
      for (const [k, v] of Object.entries(daten))
        localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
    },
    { origin: url.origin, daten: { settings, equip, gyms: [ort], today, active } },
  );
  const pg = await ctx.newPage();
  pg.on("pageerror", (e) => fehler.push(e.message));
  pg.on("dialog", async (d) => {
    fehler.push(d.message());
    await d.dismiss();
  });
  pg.setDefaultTimeout(15000);
  const zeit = (sek) => pg.clock.setFixedTime(new Date(jetzt.getTime() + sek * 1000));
  const stand = () => pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")));
  const foto = async (name) => {
    if (bilder) await pg.screenshot({ path: bilder + "-" + format + "-" + name + ".png" });
  };
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const stage = pg.getByTestId("stage-order");
  const offen = stage.locator(".set-active");
  const pause = pg.getByRole("region", { name: "Satzpause" });
  const feedback = pause.getByTestId("satzfeedback");
  const timer = pause.getByText(/^\d+:\d\d$/);
  const ende = button(pause, "Pause beenden");
  const senken = button(feedback, /Auf 47,5\s*kg/i);
  const erhoehen = button(feedback, /Auf 42,5\s*kg/i);
  const vorschau = pause.locator("#pause-ziel").getByText(/^47,5\s*kg\s*×\s*8$/);
  const empfehlung = feedback.getByTestId("atlas-ziel");
  const korrektur = button(pause, "Satz 1 korrigieren");

  // Vor dem Tippen messen. Playwright würde sonst selbst zur Schaltfläche scrollen.
  const imBild = async (el) => {
    await el.waitFor();
    const box = await el.boundingBox();
    assert.ok(
      box && box.x >= -0.5 && box.y >= -0.5 &&
        box.x + box.width <= width + 0.5 && box.y + box.height <= height + 0.5,
      format + " außerhalb des sichtbaren Bereichs: " + el + " " + JSON.stringify(box),
    );
  };
  const dock = async (...weitere) => {
    await imBild(feedback);
    assert.match(await feedback.innerText(), /ATLAS/i);
    await imBild(timer);
    await imBild(ende);
    await imBild(button(pause, "Letzten Satz rückgängig machen"));
    assert.ok(await pause.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1));
    for (const el of weitere) await imBild(el);
  };
  const sichtbar = async () => {
    const speichern = pg.getByTestId("satz-protokollieren");
    await imBild(speichern);
    for (const name of ["Gewicht 2,5 kg weniger", "Eine Wiederholung mehr"]) {
      const el = button(offen, name);
      await imBild(el);
      const box = await el.boundingBox();
      assert.ok(box.width >= 48 && box.height >= 48 && box.y + box.height <= (await pg.locator(".satzleiste").boundingBox()).y,
        format + " · gut erreichbare Taste ohne Scrollen: " + name + " " + JSON.stringify(box));
    }
    assert.ok(await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  };
  const eintragen = async (wdh, rir, ...sofort) => {
    const feld = offen.getByLabel("Wiederholungen", { exact: true });
    await feld.fill(wdh);
    await feld.press("Enter");
    const reserve = button(pause, String(rir));
    await dock(reserve, ...sofort);
    await reserve.tap();
    assert.equal(await reserve.getAttribute("aria-pressed"), "true");
    return stand();
  };
  const korrigiere = async (kg, wdh, rir, sek) => {
    await korrektur.tap();
    const dialog = pg.getByRole("dialog");
    await dialog.getByLabel("Gewicht in kg", { exact: true }).fill(kg);
    await dialog.getByLabel("Wiederholungen", { exact: true }).fill(wdh);
    await button(dialog, String(rir)).tap();
    await zeit(sek);
    await button(dialog, "Korrektur speichern").tap();
    await dialog.waitFor({ state: "hidden" });
  };

  await zeit(0);
  await pg.goto(url.origin + "/workout");
  await stage.getByRole("heading", { name: /Brustpresse/ }).waitFor();
  await pg.evaluate(() => document.fonts.ready.then(() => undefined));
  await sichtbar();
  await imBild(stage.getByTestId("atlas-start"));
  await foto("satzeingabe");
  const eins = await eintragen("6", 0, senken);
  assert.equal(eins.rest.setIdx, 1);
  assert.deepEqual(eins.entries.m0, [
    active.entries.m0[0],
    { weight: "50", reps: "6", rir: 0, erfasstAm: jetzt.getTime() },
    ...active.entries.m0.slice(2),
  ], "Kein automatischer Gewichtswechsel");
  await dock(senken, korrektur);
  assert.match(await empfehlung.innerText(), /Senken\s*47,5 kg × 8/i);
  await foto("senken");

  // Eine angehaltene oder neu gestartete Uhr fällt beim Zeitsprung im Dialog auf.
  const pruefePause = async (sek) => {
    const neu = await stand();
    assert.equal(neu.rest.endsAt, eins.rest.endsAt);
    assert.equal(neu.rest.total, eins.rest.total);
    assert.equal(neu.rest.setIdx, 1);
    const rest = eins.rest.total - sek;
    const anzeige = Math.floor(rest / 60) + ":" + String(rest % 60).padStart(2, "0");
    await pause.getByText(anzeige, { exact: true }).waitFor();
    return neu.entries.m0;
  };
  await korrigiere("40", "12", 4, 7);
  await dock(erhoehen, korrektur);
  assert.match(await empfehlung.innerText(), /Erhöhen\s*42,5 kg × 8/i);
  assert.match(await feedback.innerText(), /Satz 1\s+40 kg × 12/);
  assert.deepEqual(await pruefePause(7), [
    eins.entries.m0[0],
    { weight: "40", reps: "12", rir: 4, erfasstAm: jetzt.getTime() },
    ...eins.entries.m0.slice(2),
  ], "Korrektur darf keine Folgesätze überschreiben");
  // Auch eine kurz eingeblendete Rückmeldung zur Korrektur verdeckt
  // die neue Empfehlung und den Übernahmeknopf nicht.
  await pg.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  for (const element of [empfehlung, erhoehen]) {
    assert.ok(await element.evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), format + " · ATLAS überlagert");
  }
  await foto("erhoehen");
  await korrigiere("50", "6", 0, 14);
  await dock(senken);
  assert.deepEqual(await pruefePause(14), eins.entries.m0);
  console.log("OK  ", format, "ATLAS und Gewichtsoption sofort sichtbar, Korrekturen bei laufender Pause");

  await zeit(19);
  await senken.tap();
  await dock(vorschau);
  await button(pg, "Rückgängig").tap();
  await dock(senken);
  assert.deepEqual(await pruefePause(19), eins.entries.m0, "Nur die Gewichtsübernahme rückgängig machen");
  await senken.tap();
  await dock(vorschau);
  const soll = eins.entries.m0.map((s, i) => i === 2 ? { ...s, weight: "47.5" } : s);
  assert.deepEqual(await pruefePause(19), soll, "Nur Satz 2 erhält 47,5 kg");
  await foto("uebernommen");
  await pg.reload();
  await dock(vorschau);
  assert.deepEqual(await pruefePause(19), soll, "Nach Neustart bleiben Gewicht und Pause erhalten");
  await ende.tap();
  await pause.waitFor({ state: "hidden" });
  assert.equal(await offen.getByLabel("Gewicht in kg", { exact: true }).inputValue(), "47.5");
  await sichtbar();
  assert.match(await pg.getByTestId("satz-protokollieren").innerText(), /47,5 kg × 8$/);
  await foto("weiter");
  console.log("OK  ", format, "Vorschau, Gewicht und laufende Pause auch nach Neuladen korrekt");

  await zeit(54);
  const zwei = await eintragen("10", 2);
  await dock();
  assert.equal(zwei.rest.setIdx, 2);
  assert.deepEqual(zwei.entries.m0.slice(0, 2), soll.slice(0, 2));
  assert.equal(zwei.entries.m0[2].weight, "47.5");
  assert.equal(zwei.entries.m0[2].reps, "10");
  assert.equal(zwei.entries.m0[2].rir, 2);
  assert.deepEqual(zwei.entries.m0[3], soll[3]);
  assert.match(await feedback.innerText(), /Satz 2\s+47,5 kg × 10/i);
  assert.match(await empfehlung.innerText(), /Halten\s*47,5 kg × 10/i);
  for (const text of await feedback.getByRole("button").allTextContents()) {
    const last = text.match(/Auf\s*(\d+(?:[,.]\d+)?)\s*kg/i);
    if (last) assert.ok(Number(last[1].replace(",", ".")) <= 47.5, "Keine Erhöhung bei 10 Wdh und RIR 2");
  }
  await foto("im-ziel");
  await button(feedback, /Auf 47,5\s*kg/i).tap();
  await ende.tap();
  await pause.waitFor({ state: "hidden" });
  assert.match(await pg.getByTestId("satz-protokollieren").innerText(), /47,5 kg × 10$/);
  await zeit(130);
  await eintragen("12", 3);
  await dock(empfehlung);
  assert.match(await empfehlung.innerText(), /Nächstes Mal/);
  assert.equal(await feedback.getByRole("button").count(), 0, "Beim Abschluss kein Gewicht ändern");
  await foto("fertig");
  // Ein freiwilliger Zusatzsatz wird sofort wieder als aktuelles Ziel
  // behandelt. Auch bei einer Erhöhung erst nach einem Tap übernehmen.
  const drittePause = (await stand()).rest;
  await button(pause, "Einen Satz hinzufügen").tap();
  const auf50 = button(feedback, /Auf 50\s*kg/i);
  await dock(auf50);
  assert.match(await empfehlung.innerText(), /Erhöhen\s*50 kg × 8/i);
  assert.equal((await stand()).entries.m0[4].weight, "47.5");
  await pg.reload();
  await dock(auf50);
  await foto("mehr");
  await auf50.tap();
  assert.match(await empfehlung.innerText(), /Erhöht\s*50 kg × 8/i);
  const neu = await stand();
  assert.equal(neu.entries.m0[4].weight, "50");
  assert.equal(neu.rest.endsAt, drittePause.endsAt);
  await ende.tap();
  await pause.waitFor({ state: "hidden" });
  assert.match(await pg.getByTestId("satz-protokollieren").innerText(), /50 kg × 8$/);
  console.log("OK  ", format, "Zusatzsatz wechselt vom Ausblick zum konkreten nächsten Satz, Erhöhung nur auf Wunsch");
  assert.deepEqual(fehler, []);
  console.log("OK  ", format, "Auch Satz 2 mit Rückmeldung, keine Steigerung bei 47,5 kg × 10 und RIR 2");
  await ctx.close();
}

let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium",
  });
  await pruefe(browser, 320, 568);
  await pruefe(browser, 375, 667);
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
