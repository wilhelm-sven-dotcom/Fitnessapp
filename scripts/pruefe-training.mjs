/**
 * Nachweis für die drei Beschwerden, die man nur am laufenden Bild prüfen kann:
 *
 *   A  40 Wiederholungen bleiben 40 (nichts wird stillschweigend gekappt).
 *   B  Das Pausen-Dock verdeckt die Satzliste nicht mehr — per Bounding-Box
 *      gemessen, nicht nach Augenmaß.
 *   C  Ist die Übung fertig, steht der Knopf zur nächsten Übung da.
 *   D  Die Satzpause rechnet aus der Uhr: Grundübungen pausieren 2:00, die
 *      Pause übersteht ein Neuladen und holt nach einem Zeitsprung (iPhone
 *      gesperrt) sofort auf.
 *   E  Meldet der Check-in „Rücken schlecht“, sind rückenkritische Übungen
 *      beim Start getauscht — auch in einem fertigen ATLAS-Plan.
 *
 * Läuft gegen den Produktions-Build auf Port 3199 (wie scripts/smoke.mjs).
 * Aufruf: node scripts/pruefe-training.mjs [screenshot-verzeichnis]
 */
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;
const SHOTS = process.argv[2] ?? null;
const exe = process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium";

const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
  stdio: "ignore",
  env: { ...process.env, PORT: String(PORT), ANTHROPIC_API_KEY: "" },
});
process.on("exit", () => server.kill("SIGTERM"));

for (let i = 0; i < 60; i++) {
  try {
    if ((await fetch(BASE + "/")).ok) break;
  } catch {
    /* noch nicht oben */
  }
  await new Promise((r) => setTimeout(r, 500));
}

const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const fehler = [];
const pruefe = (ok, text) => {
  console.log(`${ok ? "OK  " : "FEHL"} ${text}`);
  if (!ok) fehler.push(text);
};

await page.addInitScript(() => {
  localStorage.setItem(
    "wilhelm-training-settings",
    JSON.stringify({
      timeBudgetMin: 25,
      autoregOn: true,
      theme: "dark",
      onboarded: true,
      benchMigrated: true,
      themeMigratedM72: true,
      splash: "aus",
      // Ein Ort (nur „Zuhause“) → keine Ortsfrage; die prüft pruefe-ort.mjs.
      orteM1: true,
    }),
  );
});

await page.goto(BASE + "/", { waitUntil: "networkidle" });
await page.getByText("Los geht", { exact: false }).first().waitFor({ timeout: 15000 });
await page.getByText("Los geht", { exact: false }).first().click();
await page.getByText("Überspringen").first().click();
await page.getByLabel("Aufwärmen beenden").click();
await page.getByTestId("stage-order").waitFor({ timeout: 15000 });

// ── A · 40 Wiederholungen ───────────────────────────────────────────────
const inputs = page.locator(".set-active input");
const zwei = (await inputs.count()) >= 2;
if (zwei) {
  await inputs.nth(0).fill("20");
  await inputs.nth(1).fill("40");
  await inputs.nth(1).press("Enter");
} else {
  await inputs.nth(0).fill("40");
  await inputs.nth(0).press("Enter");
}
await page.getByText("Pause", { exact: false }).first().waitFor({ timeout: 8000 });
const stageText = (await page.getByTestId("stage-order").innerText()) ?? "";
pruefe(/\b40\b/.test(stageText), `A · 40 Wiederholungen stehen im Logbuch`);
pruefe(!/\b20 Wdh\b/.test(stageText.replace(/20 kg/g, "")), "A · keine Verwechslung kg ↔ Wdh");

// ── B · Dock verdeckt nichts ────────────────────────────────────────────
const dock = page.locator('section[aria-label="Satzpause"]');
await dock.waitFor({ state: "visible", timeout: 8000 });
await page.waitForTimeout(400);
const dockBox = await dock.boundingBox();
// Ein festes Dock überdeckt zwangsläufig alles, was gerade darunter
// durchscrollt. Die Frage ist nicht „liegt etwas darunter", sondern: kann man
// WEIT GENUG scrollen, dass die letzte Satzzeile frei steht? Genau das war
// vorher nicht möglich — der Auslauf war zu knapp bemessen.
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(400);
// Das Eingabefeld steht jetzt vor den gespeicherten und folgenden Sätzen.
// Für die unterste Zeile auch die Start- und Korrekturtasten messen.
const zeilen = page.getByTestId("stage-order").locator(
  '[data-testid="satz-aktiv"], button[aria-label^="Satz "][aria-label$=" bearbeiten"], button[aria-label^="Satz "][aria-label$=" starten"]',
);
const n = await zeilen.count();
let tiefste = 0;
for (let i = 0; i < n; i++) {
  const b = await zeilen.nth(i).boundingBox();
  if (b) tiefste = Math.max(tiefste, b.y + b.height);
}
pruefe(
  dockBox != null && tiefste > 0 && tiefste <= dockBox.y + 1,
  `B · nach dem Scrollen endet die Satzliste bei ${Math.round(tiefste)} px, Dock beginnt bei ${Math.round(dockBox?.y ?? -1)} px`,
);
// Der Inhalt muss so weit auslaufen, dass man bis unter das Dock scrollen kann.
const auslauf = await page.evaluate(() => {
  const el = document.querySelector('[data-testid="session-root"]');
  return el ? parseFloat(getComputedStyle(el).paddingBottom) : 0;
});
pruefe(
  dockBox != null && auslauf >= dockBox.height,
  `B · Auslauf ${Math.round(auslauf)} px ≥ Dock-Höhe ${Math.round(dockBox?.height ?? 0)} px`,
);
if (SHOTS) await page.screenshot({ path: `${SHOTS}/dock.png` });

// ── C · Knopf zur nächsten Übung, sobald die Übung fertig ist ───────────
for (let runde = 0; runde < 8; runde++) {
  const offen = page.locator(".set-active input");
  if ((await offen.count()) === 0) break;
  const mehrere = (await offen.count()) >= 2;
  if (mehrere) {
    await offen.nth(0).fill("20");
    await offen.nth(1).fill("12");
    await offen.nth(1).press("Enter");
  } else {
    await offen.nth(0).fill("12");
    await offen.nth(0).press("Enter");
  }
  await page.waitForTimeout(350);
}
const weiter = page.getByRole("button", { name: /Nächste Übung|Zum Abschluss/ }).first();
const sichtbar = await weiter.isVisible().catch(() => false);
pruefe(sichtbar, "C · Knopf zur nächsten Übung erscheint nach dem letzten Satz");
if (sichtbar) {
  const box = await weiter.boundingBox();
  const stage = await page.getByTestId("stage-order").boundingBox();
  pruefe(
    box != null && stage != null && box.y >= stage.y,
    "C · Knopf liegt in der Bühne, nicht am Seitenende",
  );
}
if (SHOTS) await page.screenshot({ path: `${SHOTS}/fertig.png` });

// ── D · Satzpause aus der Uhr ───────────────────────────────────────────
{
  const pg = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await pg.addInitScript(() => {
    localStorage.setItem(
      "wilhelm-training-settings",
      JSON.stringify({
        timeBudgetMin: 25,
        autoregOn: true,
        theme: "dark",
        onboarded: true,
        benchMigrated: true,
        themeMigratedM72: true,
        splash: "aus",
        orteM1: true,
      }),
    );
  });
  await pg.goto(BASE + "/", { waitUntil: "networkidle" });
  await pg.getByText("Los geht", { exact: false }).first().click();
  await pg.getByText("Überspringen").first().click();
  await pg.getByLabel("Aufwärmen beenden").click();
  await pg.getByTestId("stage-order").waitFor({ timeout: 15000 });
  const felder = pg.locator(".set-active input");
  if ((await felder.count()) >= 2) {
    await felder.nth(0).fill("20");
    await felder.nth(1).fill("10");
    await felder.nth(1).press("Enter");
  } else {
    await felder.nth(0).fill("10");
    await felder.nth(0).press("Enter");
  }
  const pause = pg.locator('section[aria-label="Satzpause"]');
  await pause.waitFor({ state: "visible", timeout: 8000 });
  const timer = pause.getByRole("button", { name: "Pausentimer und Sperrbildschirm" });
  const uhr = async () => (await timer.getByText(/^\d+:\d\d$/).innerText()).trim();
  const sek = (t) => {
    const [m, x] = t.split(":").map(Number);
    return m * 60 + x;
  };
  // Die erste Übung des Basisplans ist eine Grundübung (Kniebeuge-Muster).
  const von = (await pause.innerText()).match(/von (\d+:\d+)/)?.[1];
  pruefe(von === "2:00", `D · Grundübung pausiert 2:00 (Dock sagt „von ${von}“)`);
  const a = await uhr();
  await pg.waitForTimeout(2100);
  const b = await uhr();
  pruefe(
    sek(a) - sek(b) >= 2 && sek(a) - sek(b) <= 3,
    `D · Pause läuft in Echtzeit (${a} → ${b})`,
  );
  await pg.reload({ waitUntil: "networkidle" });
  const da = await pause
    .waitFor({ state: "visible", timeout: 10000 })
    .then(() => true)
    .catch(() => false);
  const c = da ? await uhr() : "–";
  pruefe(da && sek(c) <= sek(b) && sek(c) >= sek(b) - 8, `D · Pause übersteht das Neuladen (${b} → ${c})`);
  // Wie nach einer Sperre: die Uhr ist 5 Minuten weiter, die App wird wieder
  // sichtbar. Ein Zähler stünde noch bei der alten Restzeit.
  await pg.evaluate(() => {
    const echt = Date.now.bind(Date);
    Date.now = () => echt() + 300000;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await pg.waitForTimeout(700);
  pruefe(
    da && /Pause vorbei/.test(await pause.innerText()),
    "D · nach 5 Minuten Sperre steht „Pause vorbei“",
  );
  await pg.close();
}

// ── E · Rückenschonung aus dem Check-in ─────────────────────────────────
{
  const pg = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await pg.addInitScript(() => {
    localStorage.setItem(
      "wilhelm-training-settings",
      JSON.stringify({
        timeBudgetMin: 45,
        autoregOn: true,
        theme: "dark",
        onboarded: true,
        benchMigrated: true,
        themeMigratedM72: true,
        splash: "aus",
        orteM1: true,
      }),
    );
    // Ein fertiger ATLAS-Plan mit zwei rückenkritischen Übungen.
    if (!localStorage.getItem("wilhelm-training-today")) {
      const d = new Date();
      const tag = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const item = (id, exerciseId) => ({ id, exerciseId, sets: 3, repLow: 8, repHigh: 12, why: "", intro: "" });
      localStorage.setItem(
        "wilhelm-training-today",
        JSON.stringify({
          id: "today-test",
          date: tag,
          name: "Ganzkörper · Test",
          focus: "Test",
          briefing: "",
          items: [item("i1", "rdl_db"), item("i2", "bench_db"), item("i3", "crunch")],
          source: "atlas",
          variant: "normal",
          createdAt: d.toISOString(),
          schemaVersion: 1,
        }),
      );
    }
  });
  await pg.goto(BASE + "/", { waitUntil: "networkidle" });
  await pg.getByText("Los geht", { exact: false }).first().click();
  await pg.getByText("Tagesform").first().waitFor({ timeout: 10000 });
  await pg.getByRole("group", { name: "Rücken" }).getByRole("button", { name: "schlecht" }).click();
  await pg.getByRole("button", { name: "Weiter zum Aufwärmen" }).click();
  await pg.getByLabel("Aufwärmen beenden").waitFor({ timeout: 10000 });
  await pg.waitForTimeout(400);
  const ids = await pg.evaluate(() => {
    const st = JSON.parse(localStorage.getItem("wilhelm-training-active") || "null");
    return st ? st.session.items.map((it) => it.exerciseId) : null;
  });
  pruefe(
    Array.isArray(ids) && !ids.includes("rdl_db") && !ids.includes("crunch"),
    `E · rückenkritische Übungen sind getauscht (${ids ? ids.join(", ") : "kein Live-Stand"})`,
  );
  pruefe(
    Array.isArray(ids) && ids.length === 3 && ids[1] === "bench_db",
    "E · die übrigen Übungen und die Reihenfolge bleiben",
  );
  await pg.close();
}

await browser.close();
server.kill("SIGTERM");
if (fehler.length) {
  console.error(`\n${fehler.length} PRÜFUNG(EN) FEHLGESCHLAGEN`);
  process.exit(1);
}
console.log("\nALLE PRÜFUNGEN BESTANDEN ✅");
