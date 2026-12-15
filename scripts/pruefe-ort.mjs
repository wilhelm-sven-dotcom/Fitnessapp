/**
 * Nachweis für die Ortswahl (Zuhause / Studio) — was man nur am laufenden
 * System sehen kann:
 *
 *   S  Bestandsprofil → nur Studio. Hanteln, Katalog und Rückkehr zur Ortswahl prüfen.
 *   A  Zwei Orte → Heute fragt „Wo trainierst du heute?“, und VOR der Wahl
 *      geht keine Anfrage an ATLAS (keine Opus-Runde für den falschen Ort).
 *   B  Studio gewählt → genau eine Anfrage; sie nennt den Ort mit seinen
 *      Einzelgeräten und „nur an Geräten“ und bietet NUR Maschinen- und
 *      Kabel-Übungen an (keine Hanteln, kein Körpergewicht).
 *   C  Umschalten auf Zuhause → neu komponiert: weder Anfrage noch Liste
 *      enthalten Maschinen- oder Kabel-Übungen.
 *   D  Reload → keine Frage mehr, der gewählte Ort bleibt.
 *   E  Bearbeitete Einheit + Umschalten → Hinweis statt stiller
 *      Neukomposition (0 Anfragen); der Knopf stellt dann für den Ort neu
 *      zusammen.
 *   F  Nur Life Fitness → drei Kabelstationen auswählen. Den Sammelschalter
 *      für weitere Kraftgeräte außerhalb dieses Modus testen.
 *   G  Leere Auswahl verhindern und Studiovorlage wiederherstellen.
 *   H  Kompakte Übungsliste, vollständige Varianten und Modellsuche prüfen.
 *   I  Studiovorlage und Satzübernahme mit einem alten Maschinenprotokoll.
 *   J  Die aktive Übung übernimmt die eingestellten 2,5-kg-Stufen.
 *
 * Läuft gegen den Produktions-Build auf Port 3199 (wie scripts/smoke.mjs).
 * Aufruf: npm run build && npm run pruefe:ort
 */
import { spawn } from "node:child_process";
import { require } from "tsx/cjs/api";
import { chromium } from "playwright";

const PORT = Number(process.env.PW_ORT_PORT || 3199);
const BASE = `http://127.0.0.1:${PORT}`;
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

const fehler = [];
const pruefe = (ok, text) => {
  console.log(`${ok ? "OK  " : "FEHL"} ${text}`);
  if (!ok) fehler.push(text);
};

// Maschinen- und Kabel-Übungen direkt aus dem Katalog (eine Quelle).
const { LIB, istGeraeteUebung, istHantelUebung } = require("../lib/exercises.ts", import.meta.url);
const { modelleFuer, STUDIO_LF1 } = require("../lib/life-fitness.ts", import.meta.url);
const idsMit = (passt) => new Set(LIB.filter((ex) => ex.req.some(passt)).map((ex) => ex.id));
const MASCHINE = idsMit((req) => req.startsWith("m_"));
const KABEL = idsMit((req) => req === "cable");
pruefe(MASCHINE.size >= 5 && KABEL.size >= 5, `Katalog gelesen (${MASCHINE.size} Maschine, ${KABEL.size} Kabel)`);

const browser = await chromium.launch({ executablePath: exe });
async function testprofil(settings, daten = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  // Ein Reload soll die Wahl behalten. Jedes Profil nur einmal einrichten.
  await ctx.addInitScript((start) => {
    if (localStorage.getItem("wilhelm-training-settings")) return;
    for (const [key, wert] of Object.entries(start))
      localStorage.setItem("wilhelm-training-" + key, JSON.stringify(wert));
  }, {
    settings: {
      timeBudgetMin: 25,
      autoregOn: true,
      theme: "dark",
      onboarded: true,
      benchMigrated: true,
      themeMigratedM72: true,
      splash: "aus",
      ...settings,
    },
    ...daten,
  });

  // Jede ATLAS-Anfrage mitschreiben, der lokale Basisplan bleibt stehen.
  const anfragen = [];
  await ctx.route("**/api/atlas/session", async (route) => {
    anfragen.push(route.request().postDataJSON());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: false }),
    });
  });
  const pg = await ctx.newPage();
  const listenIds = () =>
    pg.locator("[data-exercise-id]").evaluateAll((els) => els.map((e) => e.getAttribute("data-exercise-id")));
  const lesen = (key) => pg.evaluate((k) => JSON.parse(localStorage.getItem("wilhelm-training-" + k)), key);
  return { ctx, pg, anfragen, listenIds, lesen };
}

const studioSchalter = (pg) => pg.getByRole("switch", { name: "Nur im Studio trainieren", exact: true });
const hantelSchalter = (pg) => pg.getByRole("switch", { name: "Hantelübungen im Studio", exact: true });
const hantelStufe = (pg) => pg.getByRole("group", { name: "Gewichtsstufe für Hanteln", exact: true });
const gewaehlteStufe = (gruppe) => gruppe.locator('[aria-pressed="true"]').innerText();

async function pruefeStudiostandard() {
  // Altes Profil ohne nurStudioId. Zuhause war zuletzt aktiv.
  const { ctx, pg, anfragen, listenIds, lesen } = await testprofil(
    { orteM1: true, geraeteM1: true, activeGymId: "gym_zuhause" },
    {
      equip: ["db"],
      gyms: [
        { id: "gym_zuhause", name: "Zuhause", equip: ["db"] },
        { id: "gym_studio", name: "Testhalle", studioLF1: true, nurLifeFitness: true, nurGeraete: true, equip: STUDIO_LF1 },
      ],
      disabled: ["pushup", "leg_extension"],
    },
  );
  try {
    const ortswahl = pg.getByRole("group", { name: "Trainingsort heute" });
    const ortBearbeiten = pg.getByRole("group", { name: "Ort bearbeiten" });
    const schalter = studioSchalter(pg);
    const hanteln = hantelSchalter(pg);
    const maschinenStufe = pg.getByRole("group", { name: "Gewichtsstufe an diesem Ort", exact: true });
    const hatVorlage = async () => (await lesen("gyms")).find((g) => g.id === "gym_studio")
      ?.equip.join() === STUDIO_LF1.join();
    await pg.goto(BASE + "/", { waitUntil: "networkidle" });
    await pg.getByText("Los geht").first().waitFor({ timeout: 15000 });
    const settings = await lesen("settings");
    const ids = await listenIds();
    const mitGeraet = LIB.filter((e) =>
      (istGeraeteUebung(e) || e.pattern === "cardio") && modelleFuer(e, STUDIO_LF1).length);
    const mitHantel = LIB.filter((e) => istHantelUebung(e) &&
      (!e.req.some((k) => k.startsWith("m_")) || modelleFuer(e, STUDIO_LF1).length));
    const studioUebungen = [...mitGeraet, ...mitHantel];
    const kraftIds = new Set(studioUebungen.filter((e) => e.pattern !== "cardio").map((e) => e.id));
    const erlaubt = (id) => id !== "leg_extension" && kraftIds.has(id);
    pruefe(settings.activeGymId === "gym_studio" && (await lesen("today"))?.ort?.id === "gym_studio" &&
      await pg.getByText("Wo trainierst du heute?").isHidden() && await ortswahl.isHidden(),
      "S · das bisherige Profil startet direkt im Studio ohne Ortsfrage und Umschalter");
    const { ort, availableIds = [] } = anfragen[0] ?? {};
    pruefe(ids.length > 0 && ids.every(erlaubt) && anfragen.length === 1 && await hatVorlage() &&
      ort?.name === "Testhalle" && ort.nurGeraete === false &&
      ["Kurzhanteln", "Langhantel", "Hantelbank"].every((g) => ort.geraete.includes(g)) &&
      availableIds.includes("bench_db") && availableIds.includes("bench_bar") && availableIds.every(erlaubt),
      "S · Plan und ATLAS erlauben die 38 Modelle und Hanteln und beachten ausgeblendete Übungen");

    await pg.goto(BASE + "/uebungen", { waitUntil: "networkidle" });
    await pg.getByRole("button", { name: /Varianten anzeigen/ }).click({ timeout: 8000 });
    const ausstattung = pg.getByRole("group", { name: "Ausstattung im Studio" });
    const pruefeAuszug = async (label, erwartet) => {
      await ausstattung.getByRole("button", { name: label, exact: true }).click();
      await pg.getByText(`${erwartet.length} Treffer`, { exact: true }).waitFor({ timeout: 8000 });
      const namen = new Set(await pg.getByRole("button").locator("span").allTextContents());
      pruefe(erwartet.every((e) => namen.has(e.name)),
        `S · ${label} enthält genau die ${erwartet.length} passenden Übungen einschließlich Varianten`);
    };
    await pruefeAuszug("Hanteln", mitHantel);
    pruefe(await pg.getByText("Kurzhantel-Bankdrücken", { exact: true }).isVisible() &&
      await pg.getByText("Langhantel-Bankdrücken", { exact: true }).isVisible(),
      "S · Bankdrücken ist mit Kurzhanteln und Langhantel auswählbar");
    await pruefeAuszug("Geräte", mitGeraet);
    await pruefeAuszug("Gesamt", studioUebungen);
    pruefe(await pg.getByRole("group", { name: "Katalog für Ort" }).isHidden() &&
      await pg.getByRole("button", { name: "Alle", exact: true }).isHidden() &&
      await pg.getByRole("button", { name: "Eigene Übung anlegen", exact: true }).isHidden(),
      "S · im Studiokatalog sind die Ortswahl und das Anlegen eigener Übungen ausgeblendet");
    await pg.getByRole("button", { name: "Alle einblenden", exact: true }).click();
    await pg.getByRole("button", { name: "Rückgängig", exact: true }).waitFor();
    pruefe((await lesen("disabled")).join() === "pushup",
      "S · „Alle einblenden“ betrifft nur Studioübungen");
    const suche = pg.getByLabel("Übung suchen", { exact: true });
    await suche.fill("Liegestütze");
    await pg.getByText("0 Treffer", { exact: true }).waitFor({ timeout: 8000 });
    pruefe(await pg.getByText("Nichts gefunden", { exact: true }).isVisible(),
      "S · die Studiosuche bietet keine Liegestütze an");

    await pg.goto(BASE + "/settings", { waitUntil: "networkidle" });
    pruefe((await schalter.getAttribute("aria-checked")) === "true" && await ortBearbeiten.isHidden() &&
      (await hanteln.getAttribute("aria-checked")) === "true" &&
      await gewaehlteStufe(maschinenStufe) === "2,5 kg" && await gewaehlteStufe(hantelStufe(pg)) === "2,5 kg",
      "S · im Studio sind Hanteln aktiv und beide Gewichtsstufen starten bei 2,5 kg");
    await hantelStufe(pg).getByRole("button", { name: "1,25 kg", exact: true }).click();
    await pg.reload({ waitUntil: "networkidle" });
    pruefe(await gewaehlteStufe(hantelStufe(pg)) === "1,25 kg" && await gewaehlteStufe(maschinenStufe) === "2,5 kg",
      "S · nur die Hanteln wechseln auf 1,25 kg, die Maschinen bleiben bei 2,5 kg");
    await hanteln.click();
    await pg.reload({ waitUntil: "networkidle" });
    pruefe((await hanteln.getAttribute("aria-checked")) === "false" &&
      (await schalter.getAttribute("aria-checked")) === "true" && await hatVorlage(),
      "S · das Abschalten der Hanteln behält Studiomodus und Modellauswahl bei");
    await pg.goto(BASE + "/uebungen", { waitUntil: "networkidle" });
    await pg.getByText("28 Treffer", { exact: true }).waitFor({ timeout: 8000 });
    await suche.fill("hantel-Bankdrücken");
    await pg.getByText("0 Treffer", { exact: true }).waitFor({ timeout: 8000 });
    pruefe(await pg.getByText("Nichts gefunden", { exact: true }).isVisible(),
      "S · ohne Hanteln verbleiben 28 Studioübungen und kein Hantel-Bankdrücken");
    await pg.goto(BASE + "/settings", { waitUntil: "networkidle" });
    await hanteln.click();
    pruefe(await gewaehlteStufe(hantelStufe(pg)) === "1,25 kg" && await hatVorlage(),
      "S · nach dem Einschalten gelten die eigene Hantelstufe und dieselben 38 Modelle");
    await schalter.click();
    await ortBearbeiten.waitFor({ timeout: 8000 });
    await pg.reload({ waitUntil: "networkidle" });
    pruefe((await schalter.getAttribute("aria-checked")) === "false" &&
      (await lesen("settings")).nurStudioId === null &&
      await ortBearbeiten.getByRole("button", { name: /^Zuhause/ }).isVisible(),
      "S · nach dem Ausschalten und Neuladen ist Zuhause wieder verfügbar");
    await pg.goto(BASE + "/", { waitUntil: "networkidle" });
    await ortswahl.getByRole("button", { name: "Zuhause", exact: true }).waitFor({ timeout: 8000 });
    await pg.goto(BASE + "/uebungen", { waitUntil: "networkidle" });
    const katalog = pg.getByRole("group", { name: "Katalog für Ort" });
    const zuhause = katalog.getByRole("button", { name: "Zuhause", exact: true });
    await zuhause.click({ timeout: 8000 });
    await suche.fill("Liegestütze");
    await pg.getByText("Liegestütze", { exact: true }).first().waitFor({ timeout: 8000 });
    pruefe((await zuhause.getAttribute("aria-pressed")) === "true" &&
      await katalog.getByRole("button", { name: "Alle", exact: true }).isVisible() &&
      await pg.getByRole("button", { name: "Eigene Übung anlegen", exact: true }).isVisible(),
      "S · im Katalog ist Zuhause wieder auswählbar und die Suche findet Liegestütze");
    await pg.goto(BASE + "/settings", { waitUntil: "networkidle" });
    await schalter.click();
    await ortBearbeiten.waitFor({ state: "hidden", timeout: 8000 });
    await pg.reload({ waitUntil: "networkidle" });
    pruefe((await schalter.getAttribute("aria-checked")) === "true" &&
      (await lesen("settings")).nurStudioId === "gym_studio" && await ortBearbeiten.isHidden(),
      "S · der erneut aktivierte Studiomodus bleibt nach dem Neuladen bestehen");
  } finally {
    await ctx.close();
  }
}

try {
  await pruefeStudiostandard();
} catch (e) {
  pruefe(false, `S · Studiomodus abgebrochen: ${e instanceof Error ? e.message : String(e)}`);
}

try {
  const { pg, anfragen, listenIds, lesen } = await testprofil({ nurStudioId: null });
  const ohne = (ids, ...sets) => ids.filter((id) => sets.some((s) => s.has(id)));
  const ortKnopf = (name) => pg.getByRole("button", { name, exact: true });

  // ── A · Frage vor der Einheit, keine Anfrage vor der Wahl ─────────────
  await pg.goto(BASE + "/", { waitUntil: "networkidle" });
  await pg.getByText("Wo trainierst du heute?").first().waitFor({ timeout: 15000 });
  await pg.waitForTimeout(1500);
  pruefe(anfragen.length === 0, `A · keine ATLAS-Anfrage vor der Wahl (${anfragen.length})`);
  const startSichtbar = await pg.getByText("Los geht").first().isVisible().catch(() => false);
  pruefe(!startSichtbar, "A · noch kein „Los geht’s“");
  pruefe(
    (await pg.getByRole("button", { name: /^Zuhause/ }).count()) > 0 &&
      (await pg.getByRole("button", { name: /^Studio/ }).count()) > 0,
    "A · Kacheln Zuhause und Studio stehen",
  );

  // ── B · Studio → eine Anfrage mit Ort und Maschinen ───────────────────
  await pg.getByRole("button", { name: /^Studio/ }).first().click();
  await pg.getByText("Los geht").first().waitFor({ timeout: 8000 });
  await pg.waitForTimeout(1000);
  pruefe(anfragen.length === 1, `B · genau eine Anfrage nach der Wahl (${anfragen.length})`);
  const b = anfragen[anfragen.length - 1] ?? {};
  pruefe(b.ort?.name === "Studio", `B · Anfrage nennt den Ort („${b.ort?.name}“)`);
  pruefe(
    Array.isArray(b.ort?.geraete) && b.ort.geraete.includes("Insignia Arc Leg Press") &&
      b.ort.geraete.includes("Symbio Runner") && !b.ort.geraete.includes("Hack-Squat"),
    "B · Geräte-Liste nennt die ausgewählten Modelle",
  );
  pruefe(b.ort?.nurGeraete === true, "B · Anfrage sagt „nur an Geräten“");
  pruefe(
    (b.availableIds ?? []).some((id) => MASCHINE.has(id)),
    "B · Maschinen-Übungen sind im Studio wählbar",
  );
  const frei = (b.availableIds ?? []).filter((id) => !MASCHINE.has(id) && !KABEL.has(id));
  pruefe(
    (b.availableIds ?? []).length > 0 && frei.length === 0,
    `B · Studio nur an Geräten: keine freien Übungen (${frei.slice(0, 4).join(", ") || "keine"})`,
  );

  // Übungen ansehen, ohne das Training zu starten oder die Planung zu ändern.
  {
    const zustand = () => pg.evaluate(() => JSON.stringify(["today", "active", "log"].map(
      (key) => localStorage.getItem("wilhelm-training-" + key),
    )));
    const vorher = await zustand();
    const zeilen = pg.locator("[data-exercise-id] button");
    const vorschau = pg.getByRole("dialog");
    const oeffnen = pg.getByRole("button", { name: "Vorschau", exact: true });
    await oeffnen.click();
    await vorschau.getByText("Ausführung", { exact: true }).waitFor();
    const name = await vorschau.getByRole("heading", { level: 3 }).innerText();
    pruefe((await zeilen.first().innerText()).includes(name) &&
      await vorschau.getByText(/Life Fitness · \d{3}/).count() > 0,
      "B · Vorschau öffnet passende Übung und Modell im Studio");
    await vorschau.getByRole("button", { name: "Nächste Übung" }).click();
    const weiter = await vorschau.getByRole("heading", { level: 3 }).innerText();
    pruefe(name !== weiter && (await zeilen.nth(1).innerText()).includes(weiter), "B · Vorschau blättert in Planreihenfolge");
    await vorschau.getByRole("button", { name: "Vorherige Übung" }).click();
    await pg.keyboard.press("Escape");
    await vorschau.waitFor({ state: "hidden" });
    pruefe(await oeffnen.evaluate((e) => document.activeElement === e), "B · Escape gibt den Fokus zurück");
    await zeilen.first().click();
    await vorschau.getByRole("button", { name: "Bild 4 von 4 anzeigen" }).click();
    pruefe(await vorschau.locator(".bewegung").evaluate((e) => getComputedStyle(e).backgroundPositionX === "100%"),
      "B · Einzelbild hält am Umkehrpunkt");
    await vorschau.getByRole("button", { name: "Gerät", exact: true }).click();
    await vorschau.locator('img[src*="/geraete/life-fitness/"]').first().waitFor();
    await vorschau.getByRole("button", { name: /schließen$/ }).click();
    await vorschau.waitFor({ state: "hidden" });
    pruefe(vorher === await zustand() && anfragen.length === 1,
      "B · ohne Start, weitere ATLAS-Anfrage oder Änderungen an Plan und Verlauf");
  }

  // ── C · Umschalten auf Zuhause → ohne Maschinen und Kabel ─────────────
  await ortKnopf("Zuhause").click();
  await pg.waitForTimeout(1500);
  pruefe(anfragen.length === 2, `C · Umschalten komponiert neu (${anfragen.length} Anfragen)`);
  const c = anfragen[anfragen.length - 1] ?? {};
  pruefe(c.ort?.name === "Zuhause", `C · Anfrage nennt Zuhause („${c.ort?.name}“)`);
  pruefe(
    ohne(c.availableIds ?? [], MASCHINE, KABEL).length === 0,
    "C · keine Maschinen-/Kabel-Ids in der Anfrage",
  );
  const zuhauseIds = await listenIds();
  pruefe(zuhauseIds.length >= 3, `C · Einheit steht (${zuhauseIds.length} Übungen)`);
  pruefe(
    ohne(zuhauseIds, MASCHINE, KABEL).length === 0,
    `C · Liste ohne Maschinen/Kabel (${ohne(zuhauseIds, MASCHINE, KABEL).join(", ") || "keine"})`,
  );

  // ── D · Reload → keine Frage, Ort bleibt ──────────────────────────────
  await pg.reload({ waitUntil: "networkidle" });
  await pg.getByText("Los geht").first().waitFor({ timeout: 8000 });
  const frageNachReload = await pg.getByText("Wo trainierst du heute?").count();
  pruefe(frageNachReload === 0, "D · nach Reload keine Ortsfrage");
  pruefe(
    (await ortKnopf("Zuhause").getAttribute("aria-pressed")) === "true",
    "D · Zuhause bleibt gewählt",
  );

  // ── E · Bearbeitet + Umschalten → Hinweis, keine stille Neukomposition ─
  await pg.getByText("Bearbeiten", { exact: false }).first().click();
  await pg.getByText("Einheit bearbeiten").waitFor({ timeout: 8000 });
  await pg.getByLabel(/tauschen$/).first().click();
  const picker = pg.locator("div.fixed").filter({ hasText: "Übung wählen" }).last();
  await picker.waitFor({ timeout: 8000 });
  await picker.getByTestId("picker-row-name").nth(1).click();
  await pg.waitForTimeout(600);
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(600);
  const vorE = anfragen.length;
  await ortKnopf("Studio").click();
  await pg.waitForTimeout(1500);
  pruefe(anfragen.length === vorE, `E · keine Anfrage für die bearbeitete Einheit (${anfragen.length - vorE})`);
  const hinweis = await pg.getByText("Diese Einheit ist für Zuhause geplant", { exact: false }).count();
  pruefe(hinweis > 0, "E · Hinweis „für Zuhause geplant“ steht");
  await pg.getByText("Für Studio neu zusammenstellen", { exact: false }).first().click();
  await pg.waitForTimeout(1500);
  pruefe(anfragen.length === vorE + 1, `E · Knopf stellt neu zusammen (${anfragen.length - vorE} Anfrage)`);
  pruefe(
    (await pg.getByText("Diese Einheit ist für Zuhause geplant", { exact: false }).count()) === 0,
    "E · Hinweis ist danach weg",
  );

  // ── F · Geräte im Studio ändern → Heute komponiert ohne Maschinen ─────
  await pg.goto(BASE + "/settings", { waitUntil: "networkidle" });
  await pg.getByText("Orte & Geräte").first().waitFor({ timeout: 8000 });
  const lf = pg.getByRole("button", { name: /^Life Fitness/ });
  const nurLF = pg.getByRole("switch", { name: "Nur Life Fitness", exact: true });
  const gewicht = pg.getByRole("group", { name: "Gewichtsstufe an diesem Ort" });
  const stufe = () => gewaehlteStufe(gewicht);
  const kraft = pg.getByRole("button", { name: "Kraftgeräte", exact: true });
  const nurModelle = async () => (await nurLF.getAttribute("aria-checked")) === "true" &&
    await kraft.isHidden() && await pg.getByText("Kraftgeräte einzeln", { exact: true }).isHidden();
  const orteLesen = () => lesen("gyms");
  const hatVorlage = (orte) => orte.find((g) => g.name === "Studio")?.equip.join() === STUDIO_LF1.join();
  pruefe(await nurModelle(), "F · Nur Life Fitness ist aktiv, pauschale Kraftgeräte sind ausgeblendet");
  pruefe((await lf.innerText()).includes("38 ausgewählt") && hatVorlage(await orteLesen()),
    "F · im Studio stehen ausschließlich die 38 Modelle der Vorlage");
  await lf.click();
  const dialog = pg.getByRole("dialog");
  const knopf = (name) => dialog.getByRole("button", { name, exact: true });
  await knopf("Nummern einfügen").click();
  const nummern = dialog.getByLabel("Nummern aus dem Bildkatalog");
  await nummern.fill("LF1: 066, 000");
  pruefe(await knopf("Übernehmen").isDisabled(), "F · fehlerhafte Listen lassen sich nicht übernehmen");
  await nummern.fill("LF1: 066, 068, 069");
  await knopf("3 übernehmen").click();
  await knopf("Speichern").click();
  await dialog.waitFor({ state: "hidden" });
  await nurLF.click();
  await kraft.waitFor({ timeout: 8000 });
  pruefe((await nurLF.getAttribute("aria-checked")) === "false", "F · weitere Geräte sind wieder wählbar");
  await gewicht.getByRole("button", { name: "5 kg", exact: true }).click();
  pruefe(await stufe() === "5 kg", "F · der gemischte Gerätepark hat eine eigene Gewichtsstufe");
  await kraft.click();
  await pg.waitForTimeout(400);
  pruefe((await kraft.getAttribute("aria-pressed")) === "true", "F · weitere Kraftgeräte eingeschaltet");
  await kraft.click();
  await pg.waitForTimeout(400);
  pruefe((await kraft.getAttribute("aria-pressed")) === "false", "F · Kraftgeräte abgewählt");
  await nurLF.click();
  await kraft.waitFor({ state: "hidden", timeout: 8000 });
  pruefe(await nurModelle() && (await lf.innerText()).includes("3 ausgewählt"),
    "F · Nur Life Fitness ist wieder aktiv und behält die drei Kabelstationen");
  pruefe(await stufe() === "2,5 kg", "F · Life Fitness nutzt 2,5 kg trotz 5 kg im gemischten Modus");
  const vorF = anfragen.length;
  await pg.goto(BASE + "/", { waitUntil: "networkidle" });
  await pg.getByText("Los geht").first().waitFor({ timeout: 8000 });
  await pg.waitForTimeout(1500);
  pruefe(anfragen.length === vorF + 1, `F · Heute stellt neu zusammen (${anfragen.length - vorF} Anfrage)`);
  const f = anfragen[anfragen.length - 1] ?? {};
  pruefe(
    ohne(f.availableIds ?? [], MASCHINE).length === 0,
    "F · keine Maschinen-Ids mehr in der Anfrage",
  );
  pruefe(ohne(await listenIds(), MASCHINE).length === 0, "F · Liste ohne Maschinen");
  pruefe(f.availableIds?.includes("lat_pulldown") && f.availableIds.includes("cable_row") &&
    !f.availableIds.includes("cable_fly"), "F · nur passende Kabelübungen");

  // ── G · Leere Auswahl sperren und Vorlage wiederherstellen ────────────
  await pg.goto(BASE + "/settings", { waitUntil: "networkidle" });
  await lf.click();
  await knopf("Auswahl (3)").click();
  await knopf("Treffer abwählen").click();
  pruefe(await knopf("Speichern").isDisabled(), "G · eine leere Life-Fitness-Auswahl lässt sich nicht speichern");
  await knopf("Abbrechen").click();
  await dialog.waitFor({ state: "hidden" });
  pruefe((await lf.innerText()).includes("3 ausgewählt"), "G · Abbrechen verwirft Änderungen");
  await lf.click();
  await knopf("Nummern einfügen").click();
  await knopf("Studiovorlage laden (38)").click();
  await knopf("Speichern").click();
  await dialog.waitFor({ state: "hidden" });
  await pg.reload({ waitUntil: "networkidle" });
  await lf.waitFor();
  const gyms = await orteLesen();
  pruefe(await nurModelle() && hatVorlage(gyms) &&
    !gyms.find((g) => g.name === "Zuhause").equip.some((k) => k.startsWith("lf:")),
    "G · nach Reload ausschließlich die 38 Modelle im Studio und keine Zuhause");

  // ── H · Varianten bleiben über die Modellnummer auffindbar ────────────
  await pg.goto(BASE + "/uebungen", { waitUntil: "networkidle" });
  const treffer = (n) => pg.getByText(`${n} Treffer`, { exact: true });
  const anzeigen = pg.getByRole("button", { name: /^12 Varianten anzeigen/ });
  const studio = pg.getByRole("group", { name: "Katalog für Ort" }).getByRole("button", { name: "Studio" });
  await anzeigen.waitFor({ timeout: 8000 });
  pruefe((await studio.getAttribute("aria-pressed")) === "true" &&
    await treffer(28).isVisible() && await pg.getByText("Gehen oder Laufen auf dem Laufband", { exact: true }).isVisible(),
    "H · Studio zeigt 28 Übungen einschließlich Cardio");
  await anzeigen.click();
  const ausblenden = pg.getByRole("button", { name: /^12 Varianten ausblenden/ });
  await ausblenden.waitFor({ timeout: 8000 });
  pruefe(await treffer(40).isVisible(), "H · mit den 12 Varianten sind 40 Übungen sichtbar");
  await ausblenden.click();
  await anzeigen.waitFor({ timeout: 8000 });
  pruefe(await treffer(28).isVisible(), "H · Varianten lassen sich wieder einklappen");
  await pg.getByLabel("Übung suchen", { exact: true }).fill("047");
  await treffer(1).waitFor({ timeout: 8000 });
  pruefe(await pg.getByRole("button").getByText("Lineare Beinpresse", { exact: true }).isVisible(),
    "H · 047 findet die Lineare Beinpresse auch bei eingeklappten Varianten");

  // ── I · Alte Sätze bleiben auch nach Auswahl des Studionamens sichtbar.
  const alterEintrag = {
    date: new Date(Date.now() - 864000000).toISOString(),
    dayKey: "today", dayName: "Rücken", focus: "Rücken", ort: "Studio",
    exercises: [{
      id: "row_machine", name: "Rudermaschine", unit: "Wdh", note: "Polster 4",
      sets: [{ weight: "20", reps: "5", warmup: true }, { weight: "52.5", reps: "10", rir: 1 }],
    }],
  };
  const alt = JSON.stringify([alterEintrag]);
  await pg.evaluate((s) => localStorage.setItem("wilhelm-training-log", s), alt);
  await pg.goto(BASE + "/settings#lf1=Test%20Studio", { waitUntil: "networkidle" });
  const uebernehmen = pg.getByRole("button", { name: "Studio übernehmen", exact: true });
  await uebernehmen.waitFor({ timeout: 8000 });
  pruefe(hatVorlage(await orteLesen()), "I · ein Link allein ändert den Ort noch nicht");
  await uebernehmen.click();
  await uebernehmen.waitFor({ state: "hidden" });
  await pg.reload({ waitUntil: "networkidle" });
  pruefe((await studioSchalter(pg).getAttribute("aria-checked")) === "true" &&
    (await lesen("settings")).nurStudioId === "gym_studio" &&
    await pg.getByRole("group", { name: "Ort bearbeiten" }).isHidden(),
    "I · Studio übernehmen aktiviert den Studiomodus und blendet die Ortswahl aus");
  await pg.getByText("Deine bisherigen Sätze · 1 zugeordnet", { exact: true }).click();
  pruefe(await pg.getByText(/069 · Rudern am Kabel/).isVisible() &&
    (await orteLesen()).some((g) => g.name === "Test Studio" && g.equip.join() === STUDIO_LF1.join()),
    "I · Vorlage verknüpft den Arbeitssatz mit Gerät 069 und behält die 38 Modelle");
  const logLesen = () => pg.evaluate(() => localStorage.getItem("wilhelm-training-log"));
  const pruefeRudersatz = async (log, schritt) => {
    await pg.goto(BASE + "/uebungen", { waitUntil: "networkidle" });
    await pg.getByLabel("Übung suchen", { exact: true }).fill("069");
    await pg.getByRole("button", { name: /^Rudern am Kabel/ }).first().click();
    await dialog.getByRole("button", { name: "Verlauf", exact: true }).click();
    await dialog.getByText("1 Satz übernommen", { exact: true }).waitFor({ timeout: 8000 });
    pruefe(await dialog.getByText("52,5 kg × 10 · RIR 1", { exact: true }).isVisible() &&
      await dialog.getByText("Polster 4", { exact: true }).isVisible() && (await logLesen()) === log,
      `I · ${schritt} zeigt Satz, Reserve und Notiz an 069 bei unverändertem Logbuch`);
  };
  await pruefeRudersatz(alt, "Erste Einrichtung");

  // Ein früher individuell benanntes Studio, dessen Protokoll nur den Namen kennt.
  const individuell = JSON.stringify([{ ...alterEintrag, ort: "Test Studio" }]);
  await pg.evaluate((s) => localStorage.setItem("wilhelm-training-log", s), individuell);
  await pg.goto(BASE + "/settings#lf1=Test%20Nord", { waitUntil: "networkidle" });
  const ortsname = pg.getByRole("textbox", { name: "Name", exact: true });
  const pruefeUmbenennung = async (name, schritt) => {
    await pg.reload({ waitUntil: "networkidle" });
    await pg.getByText("Deine bisherigen Sätze · 1 zugeordnet", { exact: true }).click({ timeout: 8000 });
    pruefe((await orteLesen()).find((g) => g.id === "gym_studio")?.name === name &&
      (await ortsname.inputValue()) === name &&
      await pg.getByText(/069 · Rudern am Kabel/).isVisible() && (await logLesen()) === individuell,
      `I · ${schritt} erhält nach Reload den Satz am Gerät 069 und das unveränderte Logbuch`);
  };
  await uebernehmen.click();
  await uebernehmen.waitFor({ state: "hidden" });
  await pruefeUmbenennung("Test Nord", "Erneute Vorlage");
  await ortsname.fill("Test West");
  await ortsname.press("Enter");
  await pg.waitForFunction(() => JSON.parse(localStorage.getItem("wilhelm-training-gyms"))
    .some((g) => g.id === "gym_studio" && g.name === "Test West"), null, { timeout: 8000 });
  await pruefeUmbenennung("Test West", "Umbenennung per Enter");
  // F hat für freie Gewichte 5 kg hinterlegt. In J kann eine Hantelübung zuerst kommen.
  await hantelStufe(pg).getByRole("button", { name: "2,5 kg", exact: true }).click();
  pruefe(await gewaehlteStufe(hantelStufe(pg)) === "2,5 kg" && await stufe() === "2,5 kg",
    "I · beide Gewichtsstufen sind für die nächste Einheit auf 2,5 kg eingestellt");
  await pruefeRudersatz(individuell, "Zweite Umbenennung");

  // ── J · Direkt an der ersten Übung des Studioplans prüfen.
  await pg.goto(BASE + "/", { waitUntil: "networkidle" });
  await pg.getByText("Los geht", { exact: false }).first().click();
  await pg.getByText("Überspringen").first().click();
  await pg.getByLabel("Aufwärmen beenden").click();
  await pg.getByTestId("stage-order").waitFor({ timeout: 15000 });
  const kg = pg.getByLabel("Gewicht in kg").first();
  const mehr = pg.getByLabel("Gewicht 2,5 kg mehr");
  const weniger = pg.getByLabel("Gewicht 2,5 kg weniger");
  await kg.fill("50");
  await mehr.click();
  pruefe(Number(await kg.inputValue()) === 52.5, "J · Plus erhöht von 50 auf 52,5 kg");
  await weniger.click();
  pruefe(Number(await kg.inputValue()) === 50, "J · Minus setzt wieder auf 50 kg");
  await kg.fill("51.25");
  await mehr.click();
  pruefe(Number(await kg.inputValue()) === 52.5 && (await logLesen()) === individuell,
    "J · Plus wählt die nächste verfügbare Stufe und das Protokoll bleibt unverändert");
} catch (e) {
  pruefe(false, `Ablauf abgebrochen: ${e instanceof Error ? e.message : String(e)}`);
}

await browser.close();
server.kill("SIGTERM");
if (fehler.length) {
  console.error(`\n${fehler.length} PRÜFUNG(EN) FEHLGESCHLAGEN`);
  process.exit(1);
}
console.log("\nALLE PRÜFUNGEN BESTANDEN ✅");
