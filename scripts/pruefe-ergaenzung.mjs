/** Übung in der laufenden Pause ergänzen. Nur beim eigenen lokalen Server
 * die ATLAS-Antwort im Browser nachbilden. Kein POST verlässt das Testprofil. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { starteServer } from "./lib/testdaten.mjs";

const extern = process.env.PW_ERGAENZUNG_BASE;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3316);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);

const equip = ["lf:ss-cp", "lf:ss-rw", "lf:ss-ab", "lf:ss-lp", "lf:ss-sp"];
const ort = {
  id: "gym_studio", name: "Teststudio", equip, nurGeraete: true, nurLifeFitness: true,
  lifeFitnessWeightStep: 2.5, studioHanteln: false,
};
const settings = {
  onboarded: true, benchMigrated: true, themeMigratedM72: true, theme: "light", splash: "aus",
  autoregOn: false, aiPlanning: false, coachLive: !extern, voiceCues: false, studioHanteln: false,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id,
};
const jetzt = new Date("2026-03-19T13:00:00Z");
const seit = new Date(jetzt.getTime() - 3 * 60_000).toISOString();
const today = {
  id: "ergaenzung", date: "2026-03-19", source: "manuell", edited: true, variant: "normal",
  schemaVersion: 1, name: "Studio", focus: "Training", briefing: "", createdAt: seit,
  items: [{ id: "m0", exerciseId: "chest_press_machine", sets: 2, repLow: 8, repHigh: 12, why: "", intro: "" }],
};
const active = {
  session: today, currentIndex: 0, phase: "exercise", startedAt: seit, backSafe: false, schemaVersion: 1,
  entries: { m0: [
    { warmup: true, weight: "20", reps: "5" },
    { weight: "50", reps: "" }, { weight: "50", reps: "" },
  ] },
};

let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, locale: "de-DE",
    timezoneId: "Europe/Berlin", reducedMotion: "reduce", serviceWorkers: "block",
  });
  const antwort = "Zieh die Ellbogen beim Rudern kontrolliert zurück.";
  const transkripte = [];
  let verzoegert;
  const aktuell = "Für neun Wiederholungen mit Reserve passt das Gewicht.";
  await ctx.routeWebSocket("**/*", (ws) => ws.close());
  await ctx.route("**/*", async (route) => {
    const req = route.request();
    const ziel = new URL(req.url());
    if (ziel.origin !== url.origin) return route.abort();
    if (!extern && req.method() === "POST" && ziel.pathname === "/api/atlas/set") {
      const { transcript } = req.postDataJSON();
      transkripte.push(transcript);
      if (/AKTUELL:.*Rudermaschine.*40 kg × 8 Wdh/.test(transcript)) {
        verzoegert = route;
        return;
      }
      const say = /AKTUELL:.*Rudermaschine.*37[.,]5 kg × 9 Wdh/.test(transcript)
        ? aktuell : /AKTUELL:.*Rudermaschine/.test(transcript) ? antwort : "Drücke gleichmäßig.";
      // Nach der Gewichtskorrektur entspricht die lokale Empfehlung dem
      // korrigierten Gewicht statt der noch eingestellten 40 kg.
      const adjustment = say === aktuell ? { kind: "weight", value: 37.5 } : null;
      return route.fulfill({ json: { ok: true, call: { say, adjustment } } });
    }
    if (!["GET", "HEAD"].includes(req.method()) || ziel.pathname.startsWith("/api/")) return route.abort();
    const headers = await req.allHeaders();
    delete headers.cookie;
    delete headers.authorization;
    return route.continue({ headers });
  });
  await ctx.addInitScript(({ origin, daten }) => {
    if (window !== window.top || location.origin !== origin || localStorage.getItem("wilhelm-training-settings")) return;
    for (const [k, v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { origin: url.origin, daten: { settings, equip, gyms: [ort], today, active } });

  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", e => fehler.push(e.message));
  pg.setDefaultTimeout(15000);
  const zeit = (sek) => pg.clock.setFixedTime(new Date(jetzt.getTime() + sek * 1000));
  const stand = () => pg.evaluate(() => JSON.parse(localStorage.getItem("wilhelm-training-active")));
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const stage = pg.getByTestId("stage-order");
  const pause = pg.getByRole("region", { name: "Satzpause" });
  const satz = async (kg, wdh) => {
    const zeile = stage.locator(".set-active");
    await zeile.getByLabel("Gewicht in kg", { exact: true }).fill(kg);
    const feld = zeile.getByLabel("Wiederholungen", { exact: true });
    await feld.fill(wdh);
    await feld.press("Enter");
    await button(pause, "2").tap();
  };
  const weiter = async () => {
    await button(pause, "Pause beenden").tap();
    await pause.waitFor({ state: "hidden" });
  };
  const auswahl = pg.getByRole("dialog", { name: "Übung wählen" });
  const optionen = auswahl.getByTestId("picker-row-name");
  const oeffnen = async () => {
    await button(pg, "Übung hinzufügen").tap();
    await auswahl.waitFor();
    if (process.env.PW_FEEDBACK_BILDER)
      await pg.screenshot({ path: process.env.PW_FEEDBACK_BILDER + "-auswahl.png" });
    await optionen.first().waitFor();
    assert.equal(await optionen.filter({ hasText: /Brustpresse/ }).count(), 0);
  };

  await zeit(0);
  await pg.goto(url.origin + "/workout");
  await stage.getByRole("heading", { name: /Brustpresse/ }).waitFor();
  await satz("50", "10");
  const vorher = await stand();
  assert.equal(vorher.entries.m0[1].rir, 2);
  assert.equal(vorher.rest.setIdx, 1);
  await oeffnen();
  await optionen.filter({ hasText: /^Rudermaschine$/ }).tap();
  const dialog = pg.getByRole("dialog", { name: "Übung hinzufügen" });
  const atlas = dialog.getByRole("region", { name: "ATLAS-Einschätzung" });
  await atlas.waitFor();
  assert.match(await dialog.innerText(), /Rudermaschine/);
  assert.match(await atlas.innerText(), /ATLAS.*Rücken/s);
  if (process.env.PW_FEEDBACK_BILDER)
    await pg.screenshot({ path: process.env.PW_FEEDBACK_BILDER + "-ergaenzung.png" });
  const status = dialog.getByRole("status").filter({ hasText: /\d+ S(?:atz|ätze)/ });
  const anzahl = async () => Number((await status.innerText()).match(/(\d+) S(?:atz|ätze)/)[1]);
  const start = await anzahl();
  const mehr = button(dialog, "Einen Arbeitssatz mehr");
  const delta = await mehr.isEnabled() ? 1 : -1;
  await (delta === 1 ? mehr : button(dialog, "Einen Arbeitssatz weniger")).tap();
  const n = await anzahl();
  assert.equal(n, start + delta);
  await zeit(9);
  await button(dialog, "Zum Training hinzufügen").tap();
  await dialog.waitFor({ state: "hidden" });
  await pause.waitFor();
  const neu = await stand();
  assert.deepEqual(neu.session.items.map(x => x.exerciseId), ["chest_press_machine", "row_machine"]);
  assert.deepEqual(neu.session.items[0], vorher.session.items[0]);
  assert.deepEqual(neu.entries.m0, vorher.entries.m0);
  assert.deepEqual(neu.rest, vorher.rest);
  assert.equal(neu.currentIndex, 0);
  const rudern = neu.session.items[1];
  assert.equal(rudern.sets, n);
  const offen = neu.entries[rudern.id].filter(s => !s.warmup);
  assert.equal(offen.length, n);
  assert.ok(offen.every(s => !s.reps));
  console.log("OK   ATLAS-Einschätzung, geänderte Satzanzahl und Ergänzung bei laufender Pause");

  await pg.reload();
  await pause.waitFor();
  const geladen = await stand();
  assert.deepEqual(geladen.session.items, neu.session.items);
  assert.deepEqual(geladen.entries, neu.entries);
  assert.deepEqual(geladen.rest, vorher.rest);
  await oeffnen();
  assert.equal(await optionen.filter({ hasText: /Rudermaschine/ }).count(), 0);
  await button(auswahl, "Übung wählen schließen").tap();
  await weiter();
  await zeit(45);
  await satz("50", "9");
  await weiter();
  await button(stage, /Nächste Übung/).tap();
  await stage.getByRole("heading", { name: /Rudermaschine/ }).waitFor();
  await zeit(90);
  await satz("40", "11");
  const feedback = pause.getByTestId("satzfeedback");
  await feedback.waitFor();
  assert.match(await feedback.innerText(), /ATLAS/i);
  const ende = await stand();
  assert.equal(ende.rest.itemId, rudern.id);
  const erster = ende.entries[rudern.id].find(s => !s.warmup);
  assert.deepEqual([erster.weight, erster.reps, erster.rir], ["40", "11", 2]);
  assert.deepEqual(ende.entries.m0.slice(1).map(s => s.reps), ["10", "9"]);
  console.log("OK   Nach Neuladen keine Duplikate, beide Geräte mit eigenen Einträgen und ATLAS-Feedback");
  if (!extern) {
    await feedback.getByText(antwort).waitFor();
    const text = transkripte.at(-1);
    assert.match(text, /Brustpresse.*50 kg × 10 Wdh, RIR 2.*50 kg × 9 Wdh, RIR 2/);
    assert.ok(text.includes("Satz 1/" + n + " von Rudermaschine beendet — 40 kg × 11 Wdh, RIR 2"));
    console.log("OK   Lokale ATLAS-Simulation erhält bisherigen Verlauf und den neuen Rudersatz");
    const aendern = async (kg, wdh) => {
      await button(pause, "Satz 1 korrigieren").tap();
      const sheet = pg.getByRole("dialog", { name: "Satz 1 korrigieren" });
      await sheet.getByLabel("Gewicht in kg", { exact: true }).fill(kg);
      await sheet.getByLabel("Wiederholungen", { exact: true }).fill(wdh);
      if (process.env.PW_FEEDBACK_BILDER)
        await pg.screenshot({ path: process.env.PW_FEEDBACK_BILDER + "-korrektur.png" });
      await button(sheet, "Korrektur speichern").tap();
      await sheet.waitFor({ state: "hidden" });
    };
    await aendern("40", "8");
    for (let i = 0; i < 120 && !verzoegert; i++) await pg.waitForTimeout(100);
    assert.ok(verzoegert, "ATLAS erhält eine neue Anfrage bei Korrektur");
    await aendern("37,5", "9");
    await feedback.getByText(aktuell).waitFor();
    await feedback.getByRole("button", { name: /Auf 37,5 kg/ }).waitFor();
    assert.doesNotMatch(transkripte.at(-1), /40 kg × (8|11) Wdh/);
    const fertig = pg.waitForResponse(r => r.url().endsWith("/api/atlas/set"));
    await verzoegert.fulfill({ json: { ok: true, call: { say: "Veraltete Rückmeldung" } } });
    await (await fertig).finished();
    await pg.waitForTimeout(250);
    assert.ok((await feedback.innerText()).includes(aktuell), "Keine veraltete Reaktion");
    assert.equal((await stand()).rest.endsAt, ende.rest.endsAt);
    console.log("OK   Bei zwei Korrekturen bleibt die aktuelle ATLAS-Antwort trotz verspäteter Rückmeldung bestehen");
    await button(pause, "Satz 1 korrigieren").tap();
    const sheet = pg.getByRole("dialog", { name: "Satz 1 korrigieren" });
    await button(sheet, "Eintrag entfernen").tap();
    await button(sheet, "Entfernen").tap();
    await pause.waitFor({ state: "hidden" });
    const leer = await stand();
    assert.ok(!leer.rest);
    assert.equal(leer.entries[rudern.id].filter(s => !s.warmup && s.reps).length, 0);
    await satz("35", "10");
    assert.equal((await stand()).rest.itemId, rudern.id);
    console.log("OK   Versehentlicher Eintrag entfernt, erneut protokolliert und Pause neu gestartet");
  }
  assert.deepEqual(fehler, []);
  await ctx.close();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
