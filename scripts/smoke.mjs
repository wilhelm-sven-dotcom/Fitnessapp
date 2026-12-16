/**
 * End-to-End-Smoke-Test gegen den Produktions-Build — OHNE API-Key, damit
 * bewusst die deterministischen Fallback-Pfade laufen (ATLAS-KI still).
 *
 *   npm run build && npm run smoke
 *
 * Startet selbst `next start` auf Port 3199, fährt die Kern-Reise ab:
 * Boot ohne Splash → Ortsfrage (Zuhause) → Heute angesetzt → Editor-Tausch → Los geht’s →
 * Check-in überspringen → Aufwärmen → Satz loggen (Inline-Pause, ATLAS-Zeile)
 * → Reload mitten in der Einheit (Resume!) → Abschluss speichern → Verlauf
 * zeigt die Einheit → Katalog-Filter + eigene Übung → Gerätebilder im
 * Katalog Studio laden → Alt-Log (A/B/C) rendert.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { chromium } from "playwright";

const PORT = 3199;
const BASE = `http://localhost:${PORT}`;

const exe =
  process.env.SMOKE_CHROMIUM ??
  (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);

let step = "server";
const fail = (msg) => {
  console.error(`\nFEHLGESCHLAGEN @ ${step}: ${msg}`);
  process.exitCode = 1;
};

// ── Server hochfahren ──
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
  stdio: "ignore",
  env: { ...process.env, ANTHROPIC_API_KEY: "" },
});
const killServer = () => {
  try {
    server.kill();
  } catch {
    /* schon weg */
  }
};
process.on("exit", killServer);

const waitForServer = async () => {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE + "/");
      if (r.ok) return;
    } catch {
      /* noch nicht oben */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Server startet nicht (npm run build vergessen?)");
};

const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
page.on("pageerror", (e) => console.error(`  PAGEERROR @ ${step}: ${e.message}`));

// Onboarding überspringen + ein Alt-Format-Log (A/B/C-Ära) einspielen —
// die App muss Bestandsdaten crashfrei rendern.
await page.addInitScript(() => {
  if (!window.localStorage.getItem("wilhelm-training-settings")) {
    window.localStorage.setItem(
      "wilhelm-training-settings",
      JSON.stringify({
        timeBudgetMin: 25,
        nurStudioId: null, // Ortswechsel zwischen Zuhause und Studio prüfen.
        autoregOn: true,
        theme: "dark",
        onboarded: true,
        benchMigrated: true,
        // Startbild aus: die Choreografie hält den Kaltstart bewusst ~2,4 s
        // fest. Für die Durchlauf-Checks wäre das nur Wartezeit ohne Aussage —
        // das Startbild selbst prüft Schritt 11 gezielt.
        splash: "aus",
      }),
    );
  }
  if (!window.localStorage.getItem("wilhelm-training-log")) {
    window.localStorage.setItem(
      "wilhelm-training-log",
      JSON.stringify([
        {
          date: new Date(Date.now() - 3 * 86400000).toISOString(),
          dayKey: "A",
          dayName: "Ganzkörper A",
          focus: "Beine & Druck",
          exercises: [
            {
              id: "goblet",
              name: "Goblet Squat",
              unit: "Wdh",
              sets: [{ weight: "20", reps: "10", rir: 2 }],
            },
          ],
        },
      ]),
    );
  }
});

try {
  await waitForServer();
  console.log("Server läuft — Smoke beginnt.\n");

  // ── 0 · Sicherheits-Header an Seite, Datei und API (next.config.mjs) ──
  step = "kopf";
  for (const pfad of ["/", "/workout", "/settings", "/sw.js", "/api/atlas/status"]) {
    const r = await fetch(BASE + pfad);
    const k = (name) => r.headers.get(name) ?? "";
    const fehlt = [
      k("x-content-type-options") === "nosniff" || "X-Content-Type-Options",
      k("referrer-policy") === "strict-origin-when-cross-origin" || "Referrer-Policy",
      k("x-frame-options") === "DENY" || "X-Frame-Options",
      /frame-ancestors 'none'/.test(k("content-security-policy")) || "Content-Security-Policy",
      (k("permissions-policy").split(",").map(x => x.trim()).filter(x => x.startsWith("microphone=")).join() ===
        (pfad === "/" || pfad === "/workout" ? "microphone=(self)" : "microphone=()") &&
        !/camera/.test(k("permissions-policy"))) || "Permissions-Policy für Diktat und Fortschrittsfotos",
      !r.headers.has("x-powered-by") || "X-Powered-By steht noch da",
    ].filter((x) => x !== true);
    if (fehlt.length) throw new Error(`${pfad}: ${fehlt.join(", ")}`);
  }
  console.log("OK kopf: Sicherheits-Header an Seite, Service Worker und API");

  // ── 1 · Boot ohne Splash: nach 1,5 s direkt auf die Ortsfrage warten.
  // „Los geht’s“ darf hier bis zur Wahl gerade nicht erscheinen. ──
  step = "boot";
  const t0 = Date.now();
  await page.goto(BASE + "/", { waitUntil: "domcontentloaded" });
  await page.getByText("Deine Einheit heute", { exact: false }).first().waitFor({ timeout: 1500 }).catch(async () => {
    await page.getByText("Wo trainierst du heute?", { exact: true }).first().waitFor({ timeout: 3000 });
  });
  if (await page.locator("#splash").isVisible()) throw new Error("Startbild trotz deaktivierter Einstellung");
  console.log(`OK boot: Inhalt nach ${Date.now() - t0} ms, kein Splash`);

  // ── 2 · Ortsfrage: zwei vorbelegte Orte → erst wählen, dann komponieren ──
  step = "ort";
  await page.getByText("Wo trainierst du heute?", { exact: false }).first().waitFor({ timeout: 5000 });
  // innerText = sichtbarer Text; textContent enthielte auch den
  // Richtungsvertrag im <script> des Layouts (dort steht „Los geht’s“).
  const vorWahl = await page.locator("body").innerText();
  if (/Los geht/i.test(vorWahl)) throw new Error("Einheit steht schon vor der Ortswahl");
  await page.getByRole("button", { name: /^Studio/ }).first().waitFor({ timeout: 3000 });
  await page.getByRole("button", { name: /^Zuhause/ }).first().click();
  console.log("OK ort: Frage steht, Zuhause gewählt");

  // ── 3 · Heute: komponierte Einheit mit ≥3 Übungen + why-Zeilen ──
  step = "heute";
  await page.getByText("Los geht", { exact: false }).first().waitFor({ timeout: 8000 });
  // Zeilen der Übungsliste zählen (früher: /0[123]/ auf textContent — das
  // traf auch Kadernummern und Ziffern des Startbilds und bestand immer).
  const zeilen = await page.locator("[data-exercise-id]").count();
  if (zeilen < 3) throw new Error(`Übungsliste zu kurz (${zeilen} Zeilen)`);
  console.log("OK heute: Einheit frisch komponiert (Fallback-Generator)");

  // ── 4 · Editor: Übung tauschen greift ──
  step = "editor";
  await page.getByText("Bearbeiten", { exact: false }).first().click();
  await page.getByText("Einheit bearbeiten").waitFor({ timeout: 5000 });
  const firstName = (
    await page.getByTestId("edit-row-name").first().textContent()
  )?.trim();
  await page.getByLabel(/tauschen$/).first().click();
  // Oberstes Sheet („Übung wählen") — die zweite Zeile ist sicher eine
  // Alternative (die erste kann die aktuelle Übung sein).
  const picker = page.locator('[data-sheet="Übung wählen"]').last();
  await picker.waitFor({ timeout: 5000 });
  const rows = picker.getByTestId("picker-row-name");
  const target =
    (await rows.nth(0).textContent())?.trim() === firstName ? rows.nth(1) : rows.nth(0);
  const targetName = (await target.textContent())?.trim();
  await target.click();
  await page.waitForTimeout(600);
  const editTxt = (await page.textContent("body")) ?? "";
  if (targetName && !editTxt.includes(targetName))
    throw new Error("Getauschte Übung erscheint nicht in der Einheit");
  await page.keyboard.press("Escape");
  await page.waitForTimeout(500);
  console.log("OK editor: Tausch im Edit-Sheet greift");

  // ── 5 · Start → Check-in überspringen → Aufwärmen → Bühne ──
  step = "start";
  await page.getByText("Los geht", { exact: false }).first().click();
  await page.waitForURL("**/workout", { timeout: 8000 });
  await page.getByText("Tagesform").first().waitFor({ timeout: 8000 });
  await page.getByText("Überspringen").first().click();
  await page.getByLabel("Aufwärmen beenden").click();
  await page.getByTestId("stage-order").waitFor({ timeout: 8000 });
  console.log("OK start: Check-in übersprungen, Bühne zeigt Übung 1");

  // ── 6 · Satz loggen → Inline-Pause + ATLAS-Zeile (kein Overlay) ──
  step = "satz";
  const inputs = page.locator(".set-active input");
  if ((await inputs.count()) >= 2) {
    await inputs.nth(0).fill("20");
    await inputs.nth(1).fill("10");
    await inputs.nth(1).press("Enter");
  } else {
    await inputs.nth(0).fill("12");
    await inputs.nth(0).press("Enter");
  }
  await page.getByText("Pause", { exact: false }).first().waitFor({ timeout: 5000 });
  // Sichtbarer Text: textContent enthielte das Richtungs-Skript im Layout,
  // in dem „ATLAS“ ohnehin steht.
  const stageTxt = await page.locator("body").innerText();
  if (!/ATLAS/i.test(stageTxt)) throw new Error("ATLAS-Panel fehlt");
  console.log("OK satz: Inline-Pause läuft, ATLAS-Zeile steht");

  // ── 7 · Reload mitten in der Einheit → Resume intakt ──
  step = "resume";
  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("stage-order").waitFor({ timeout: 8000 });
  console.log("OK resume: Einheit nach Reload nahtlos fortgesetzt");

  // ── 8 · Abschluss speichern → Sieger-Moment ──
  step = "abschluss";
  await page.getByLabel("Training beenden").click();
  await page.getByText("Zum Abschluss").first().click();
  await page.getByText("Wie fühlt sich dein unterer Rücken an?").waitFor({ timeout: 5000 });
  await page.getByText("Gut", { exact: true }).click();
  await page.getByText("Beenden & speichern").click();
  await page.waitForTimeout(1500);
  console.log("OK abschluss: Einheit gespeichert");

  // ── 9 · Verlauf: neue UND Alt-Format-Einheit rendern, Ort steht dabei ──
  step = "verlauf";
  await page.goto(BASE + "/fortschritt", { waitUntil: "networkidle" });
  await page.getByText("Verlauf", { exact: true }).first().click();
  await page.waitForTimeout(600);
  // Sichtbarer Text (innerText, Versalien aus CSS → ohne Groß/klein) — der
  // Richtungsvertrag im Layout-<script> nennt „Zuhause“ ebenfalls.
  const hist = await page.locator("body").innerText();
  if (!/Ganzkörper A/i.test(hist)) throw new Error("Alt-Format-Einheit (A/B/C) fehlt im Verlauf");
  if (!/Zuhause/i.test(hist)) throw new Error("Ort der gespeicherten Einheit fehlt im Verlauf");
  console.log("OK verlauf: neue + alte Einheiten in der Timeline, Ort „Zuhause“");

  // ── 10 · Katalog: Filter + eigene Übung ──
  step = "katalog";
  await page.goto(BASE + "/uebungen", { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  await page.getByLabel("Eigene Übung anlegen").click();
  await page.getByPlaceholder("z. B. Landmine Press").fill("Smoke-Übung");
  await page.getByText("Übung anlegen", { exact: true }).click();
  await page.waitForTimeout(600);
  const kat = (await page.textContent("body")) ?? "";
  if (!/Smoke-Übung/.test(kat)) throw new Error("Eigene Übung erscheint nicht");
  if (!/1 eigene/.test(kat)) throw new Error("Eigene-Zähler fehlt");
  console.log("OK katalog: Filter-Seite + eigene Übung");

  // Katalog Studio: Gruppen je Gerät; jedes mitgelieferte Gerätebild
  // (public/geraete/) lädt. Lazy-Bilder werden dafür sofort geladen.
  step = "gerätebilder";
  await page.getByRole("group", { name: "Katalog für Ort" }).getByRole("button", { name: "Studio", exact: true }).click();
  await page.waitForTimeout(600);
  const bilder = await page.evaluate(async () => {
    const imgs = [...document.querySelectorAll('img[src^="/geraete/"]')];
    const kaputt = [];
    for (const img of imgs) {
      img.loading = "eager";
      try {
        await img.decode();
      } catch {
        /* unten geprüft */
      }
      if (!(img.naturalWidth > 0)) kaputt.push(img.getAttribute("src"));
    }
    return { n: imgs.length, kaputt };
  });
  if (bilder.n === 0) throw new Error("Katalog Studio zeigt kein Gerätebild");
  if (bilder.kaputt.length) throw new Error(`Gerätebild lädt nicht: ${bilder.kaputt.join(", ")}`);
  console.log(`OK gerätebilder: ${bilder.n} Bilder im Katalog Studio geladen`);

  // ── 11 · Einstellungen rendern (Theme, Orte & Geräte, ATLAS-Sektion) ──
  step = "settings";
  await page.goto(BASE + "/settings", { waitUntil: "networkidle" });
  await page.waitForTimeout(600);
  const set = await page.locator("body").innerText();
  if (!/ATLAS/i.test(set) || !/Geräte/i.test(set)) throw new Error("Settings unvollständig");
  console.log("OK settings: Seite vollständig");

  // ── 12 · Startbild: erscheint beim Kaltstart und räumt sich selbst ab ──
  step = "startbild";
  const splashCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await splashCtx.addInitScript(() => {
    window.localStorage.setItem(
      "wilhelm-training-settings",
      JSON.stringify({ theme: "light", themeMigratedM72: true, onboarded: true, splash: "v3" }),
    );
  });
  const splashPage = await splashCtx.newPage();
  await splashPage.goto(BASE + "/", { waitUntil: "commit" });
  // Sichtbar, solange die App noch nicht steht …
  await splashPage.locator("#splash").waitFor({ state: "visible", timeout: 3000 });
  // … und danach restlos weg (Abgang + display:none), nicht bloß transparent.
  await splashPage.locator("#splash").waitFor({ state: "hidden", timeout: 6000 });
  await splashPage.getByText("Studio · Geräte & Hanteln", { exact: true }).waitFor({ timeout: 3000 });
  await splashCtx.close();
  console.log("OK startbild: Splash läuft und räumt sich ab");

  console.log("\nALLE SMOKE-CHECKS BESTANDEN ✅");
} catch (e) {
  fail(e instanceof Error ? e.message : String(e));
} finally {
  await browser.close();
  killServer();
}
