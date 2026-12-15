/**
 * Bereits gespeicherte Sätze im Verlauf korrigieren. Ausschließlich ein
 * lokaler Produktionsbuild und ein frisches, flüchtiges Handyprofil.
 * Aufruf nach dem Build mit node scripts/pruefe-verlauf-korrektur.mjs
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { S, SETTINGS, starteServer } from "./lib/testdaten.mjs";

const ort = {
  id: "gym_studio", name: "Teststudio", equip: ["lf:ss-cp", "lf:ss-slc"],
  nurGeraete: true, nurLifeFitness: true, studioHanteln: false,
};
const settings = {
  ...SETTINGS("light"), userName: "Test", aiPlanning: false, coachLive: false,
  orteM1: true, geraeteM1: true, activeGymId: ort.id, nurStudioId: ort.id, studioHanteln: false,
};
const rapport = { woche: "2026-03-16", lage: "vorher", text: "Veralteter Wochenrückblick" };
const veraltet = "ATLAS hat den versehentlichen Satz mitgezählt.";

// Die Verlaufsliste zeigt die neuere Einheit zuerst, das Log speichert sie
// zuletzt. Ein Aufwärmsatz vor Satz 1 prüft die zweite Indexzuordnung.
function einheit(date, dayName, debrief, sets) {
  return {
    date, dayName, dayKey: "today", focus: "Kraft", ortId: ort.id, ort: ort.name,
    durationMin: 37, backTraffic: "green", note: "Griffe geprüft", debrief: [debrief],
    exercises: [
      {
        id: "seated_leg_curl", name: "Beinbeuger sitzend", unit: "Wdh",
        modell: "lf:ss-slc", sets: [S(25, 12), S(25, 11)],
      },
      {
        id: "chest_press_machine", name: "Brustpresse (Maschine)", unit: "Wdh",
        modell: "lf:ss-cp", note: "Sitz 4", sets,
      },
    ],
  };
}
const log = [
  einheit("2026-03-16T15:15:00.000Z", "Montagstraining", "Guter Einstieg.", [
    S(45, 12), S(45, 11), S(45, 10),
  ]),
  einheit("2026-03-18T16:30:00.000Z", "Mittwochstraining", veraltet, [
    { weight: "20", reps: "6", warmup: true },
    S(50, 11, 3),
    { ...S(50, 10, 1), pauseDavorSek: 120 },
    { ...S(50, 1, 0), pauseDavorSek: 95 },
  ]),
];

const { server, base } = await starteServer(spawn, 3315);
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium" });
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 760 }, locale: "de-DE", timezoneId: "Europe/Berlin",
    reducedMotion: "reduce", serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", (ws) => ws.close());
  await ctx.route("**/*", (route) => {
    const req = route.request();
    const ziel = new URL(req.url());
    if (ziel.origin !== base || ziel.pathname.startsWith("/api/") || !["GET", "HEAD"].includes(req.method()))
      return route.abort();
    return route.continue();
  });
  await ctx.addInitScript(({ base, daten }) => {
    if (window !== window.top || location.origin !== base || sessionStorage.getItem("testprofil")) return;
    sessionStorage.setItem("testprofil", "1");
    for (const [k, v] of Object.entries(daten)) localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
  }, { base, daten: { equip: ort.equip, settings, gyms: [ort], log, rapport } });
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", (e) => fehler.push(e.message));
  await pg.clock.setFixedTime(new Date("2026-03-19T13:00:00.000Z"));
  const button = (el, name) => el.getByRole("button", { name, exact: true });
  const satz = (n) => pg.getByRole("button", { name: new RegExp("Brustpresse .*Satz " + n + " bearbeiten") });
  const dialog = pg.getByRole("dialog");
  const gewicht = dialog.getByLabel("Gewicht in kg", { exact: true });
  const wdh = dialog.getByLabel("Wiederholungen", { exact: true });
  const reserve = button(dialog.getByRole("group", { name: "RIR", exact: true }), "2");
  const lies = (key) => pg.evaluate((k) => JSON.parse(localStorage.getItem("wilhelm-training-" + k)), key);
  const oeffnen = async () => {
    await button(pg, "Verlauf").click();
    await pg.getByRole("button", { name: /Mittwochstraining/ }).click();
    await satz(2).waitFor();
  };

  await pg.goto(base + "/fortschritt");
  await oeffnen();
  await pg.getByText(veraltet, { exact: true }).waitFor();
  assert.deepEqual(await lies("log"), log);
  assert.deepEqual(await lies("rapport"), rapport);
  await satz(2).click();
  assert.equal(await gewicht.inputValue(), "50");
  assert.equal(await wdh.inputValue(), "10");
  await gewicht.fill("52,5");
  await wdh.fill("9");
  await reserve.click();
  assert.deepEqual(await lies("log"), log, "Der Entwurf darf das Log noch nicht ändern");
  await button(dialog, "Korrektur speichern").click();
  await dialog.waitFor({ state: "hidden" });

  const erwartet = structuredClone(log);
  erwartet[1].exercises[1].sets[2] = { ...S(52.5, 9, 2), pauseDavorSek: 120 };
  delete erwartet[1].debrief;
  const pruefeVerlauf = async () => {
    const stand = await lies("log");
    // Nur die Auswertung der bearbeiteten Einheit darf neu formuliert sein.
    assert.ok(!JSON.stringify(stand).includes(veraltet));
    delete stand[1].debrief;
    assert.deepEqual(stand, erwartet);
    assert.equal(await lies("rapport"), null);
    assert.equal(await pg.getByText(veraltet, { exact: true }).count(), 0);
  };
  await pruefeVerlauf();
  await pg.reload();
  await oeffnen();
  await pruefeVerlauf();
  await satz(2).click();
  assert.equal(Number((await gewicht.inputValue()).replace(",", ".")), 52.5);
  assert.equal(await wdh.inputValue(), "9");
  assert.equal(await reserve.getAttribute("aria-pressed"), "true");
  await pg.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  console.log("OK   Brustpresse korrigiert, sonstige Sätze, Pausen und Einheit unverändert, alte ATLAS-Texte weg");

  await satz(3).click();
  assert.equal(await wdh.inputValue(), "1");
  const vorLoeschung = await lies("log");
  await button(dialog, "Eintrag entfernen").click();
  const entfernen = button(dialog, "Entfernen");
  await entfernen.waitFor();
  assert.deepEqual(await lies("log"), vorLoeschung, "Entfernen erst nach der Bestätigung");
  await entfernen.click();
  await dialog.waitFor({ state: "hidden" });
  erwartet[1].exercises[1].sets.pop();
  await pruefeVerlauf();
  await pg.reload();
  await oeffnen();
  assert.equal(await satz(3).count(), 0);
  await pruefeVerlauf();
  assert.deepEqual(fehler, []);
  console.log("OK   Nur der versehentliche dritte Arbeitssatz fehlt nach dem Neuladen");
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
