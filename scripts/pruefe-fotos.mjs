/** Mobile Ansicht, lokales Foto-Staging und Vergleich ohne echte Personenbilder. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { SETTINGS, starteServer } from "./lib/testdaten.mjs";

const { server, base } = await starteServer(spawn, 3299);
let browser;
try {
  browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium",
  });
  const ctx = await browser.newContext({
    viewport: { width: 350, height: 775 },
    serviceWorkers: "block",
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
  });
  await ctx.route("**/*", (route) =>
    route.request().url().startsWith(base) && route.request().method() === "GET"
      ? route.continue()
      : route.abort(),
  );
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", (err) => fehler.push(err.message));
  await pg.addInitScript(
    (settings) => localStorage.setItem("wilhelm-training-settings", JSON.stringify(settings)),
    { ...SETTINGS("light"), aiPlanning: false },
  );
  const zeit = Date.parse("2026-04-04T10:00:00Z");
  await pg.clock.setFixedTime(new Date(zeit));
  const btn = (name) => pg.getByRole("button", { name, exact: true });
  await pg.goto(base + "/fortschritt");
  await btn("Körper").click();
  const eingabe = async (tage, seite, eintragen = true) => {
    await pg.clock.setFixedTime(new Date(zeit + 28 * 86400000));
    await btn("Körperdaten eintragen").click();
    const blatt = pg.getByRole("dialog", { name: "Körperdaten eintragen" });
    const bild = {
      mimeType: "image/webp",
      name: "foto.webp",
      buffer: readFileSync("public/geraete/life-fitness/ss-slc.webp"),
    };
    const wahl = pg.waitForEvent("filechooser");
    await btn("Galerie").click();
    await (await wahl).setFiles(bild);
    await blatt.getByText("Foto angehängt").waitFor();
    await blatt
      .getByLabel("Datum von Foto und Messwerten")
      .fill(new Date(zeit + tage * 86400000).toISOString().slice(0, 10));
    await blatt.getByRole("button", { name: seite, exact: true }).click();
    if (!eintragen) {
      await pg.keyboard.press("Escape");
      await blatt.waitFor({ state: "hidden" });
      return;
    }
    await btn("Eintragen").click();
    await blatt.waitFor({ state: "hidden" });
  };
  await eingabe(0, "Vorne", false);
  assert.equal(
    await pg.evaluate(async () =>
      (await indexedDB.databases()).some((db) => db.name === "wilhelm-training-photos"),
    ),
    false,
  );
  await eingabe(0, "Vorne");
  await eingabe(2, "Hinten");
  await pg.getByText(/Für den automatischen Vergleich fehlen/).waitFor();
  await eingabe(28, "Vorne");
  await pg.getByText("Automatische Auswahl · Vorne").waitFor();
  await pg.getByText("4 Wochen", { exact: true }).waitFor();
  const slider = pg.getByRole("slider", { name: "Vorher-Nachher-Vergleich" });
  await slider.press("End");
  assert.equal(await slider.getAttribute("aria-valuenow"), "100");
  await slider.press("ArrowLeft");
  assert.equal(await slider.getAttribute("aria-valuenow"), "95");
  await pg.waitForFunction(
    () =>
      [...document.querySelectorAll("[role=slider] img")].filter((e) => e.naturalWidth > 0)
        .length === 2,
  );
  assert.equal(await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await btn("Als Vorher-Bild setzen").nth(1).click();
  await pg.getByText(/Eigene Auswahl · Unterschiedliche Perspektiven/).waitFor();
  await btn("Start").click();
  await pg.getByText("Automatische Auswahl · Vorne").waitFor();
  await pg.reload();
  await btn("Körper").click();
  await pg.getByText("Automatische Auswahl · Vorne").waitFor();
  assert.deepEqual(fehler, []);
  console.log(
    "OK   Fotoentwurf verworfen, gleiche Perspektive automatisch verglichen, A/B, Tastatur und Neuladen",
  );
} finally {
  await browser?.close();
  server.kill("SIGTERM");
}
