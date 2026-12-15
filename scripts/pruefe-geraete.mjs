/**
 * Mobile Vorschau, echtes Web Audio und laufendes Training. Das Testprofil
 * bleibt im flüchtigen Browserkontext. Eine Veröffentlichung bekommt nur
 * Lesezugriffe auf ihre öffentlichen Seiten.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { require } from "tsx/cjs/api";
import { starteServer } from "./lib/testdaten.mjs";

const { STUDIO_EQUIP: equip } = require("../lib/exercises.ts", import.meta.url);
const extern = process.env.PW_GERAETE_BASE;
const { server, base } = extern ? { base: extern } : await starteServer(spawn, 3281);
const url = new URL(base);
assert.ok(["http:", "https:"].includes(url.protocol) && !url.username && !url.password);
const ort = {
  id: "gym_studio",
  name: "Teststudio",
  equip,
  nurGeraete: true,
  nurLifeFitness: true,
  studioHanteln: true,
};
const settings = {
  onboarded: true,
  benchMigrated: true,
  themeMigratedM72: true,
  theme: "light",
  splash: "aus",
  autoregOn: true,
  aiPlanning: false,
  coachLive: false,
  timeBudgetMin: 45,
  orteM1: true,
  geraeteM1: true,
  activeGymId: ort.id,
  nurStudioId: ort.id,
  studioHanteln: true,
  voiceCues: false,
};
const button = (el, name) => el.getByRole("button", { name, exact: true });
const start = new Date("2026-03-19T13:00:00Z");
const klang = [1175, 1175, 1397, 1397, 1568, 1568, 1760, 1397, 1046];
let browser;

async function profil(erstes = "seated_leg_curl", reduziert = false) {
  const ctx = await browser.newContext({
    viewport: { width: 375, height: 760 },
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    reducedMotion: reduziert ? "reduce" : "no-preference",
    serviceWorkers: "block",
  });
  await ctx.routeWebSocket("**/*", (ws) => ws.close());
  await ctx.route("**/*", async (route) => {
    const req = route.request(),
      ziel = new URL(req.url());
    if (
      ziel.origin !== url.origin ||
      !["GET", "HEAD"].includes(req.method()) ||
      ziel.pathname.startsWith("/api/")
    )
      return route.abort();
    const headers = await req.allHeaders();
    delete headers.cookie;
    delete headers.authorization;
    return route.continue({ headers });
  });
  const today = {
    id: "test",
    date: "2026-03-19",
    source: "manuell",
    edited: true,
    variant: "normal",
    schemaVersion: 1,
    name: "Gerätetest",
    focus: "Training",
    briefing: "",
    createdAt: start.toISOString(),
    items: [erstes, "hip_abduction", "bench_db", "chest_press_machine"].map((exerciseId, i) => ({
      id: "m" + i,
      exerciseId,
      sets: exerciseId.startsWith("block_") ? 1 : 3,
      repLow: 8,
      repHigh: 12,
      why: "",
      intro: "",
    })),
  };
  await ctx.addInitScript(
    ({ origin, daten }) => {
      if (window !== window.top || location.origin !== origin) return;
      if (!localStorage.getItem("wilhelm-training-settings")) {
        for (const [k, v] of Object.entries(daten))
          localStorage.setItem("wilhelm-training-" + k, JSON.stringify(v));
      }
      // Nur Startzeit und Frequenz der App-Oszillatoren im frischen Profil lesen.
      window.testToene = [];
      const abspielen = OscillatorNode.prototype.start;
      OscillatorNode.prototype.start = function (...args) {
        window.testToene.push([this.frequency.value, this.context.state, args[0]]);
        return abspielen.apply(this, args);
      };
    },
    { origin: url.origin, daten: { settings, equip, gyms: [ort], today } },
  );
  const pg = await ctx.newPage();
  const fehler = [];
  pg.on("pageerror", (e) => fehler.push(e.message));
  pg.setDefaultTimeout(extern ? 20000 : 10500);
  await pg.clock.setFixedTime(start);
  await pg.goto(url.origin + "/");
  await pg.getByTestId("heute-bestand").waitFor();
  return { pg, fehler, ctx };
}

async function vorschau() {
  const { pg, fehler, ctx } = await profil();
  const dialog = pg.getByRole("dialog");
  await button(pg, "Vorschau").click();
  const bild = dialog.locator(".bewegung"),
    foto = dialog.getByTestId("geraeteansicht").locator("img");
  const check = async (id, key, n) => {
    await foto.waitFor();
    await foto.evaluate((e) => e.decode());
    assert.equal(await foto.getAttribute("src"), "/geraete/life-fitness/" + key + ".webp");
    assert.equal(await bild.getAttribute("data-phasen"), String(n));
    assert.ok(
      (await bild.evaluate((e) => getComputedStyle(e).backgroundImage)).includes(
        "/bewegung/" + id + ".webp",
      ),
    );
    assert.ok(await dialog.evaluate((e) => e.scrollWidth <= e.clientWidth));
  };
  await check("seated_leg_curl", "ss-slc", 13);
  const position = () => bild.evaluate((e) => parseFloat(getComputedStyle(e).backgroundPositionX));
  const anfang = await position();
  await pg.waitForFunction(
    (x) =>
      parseFloat(
        getComputedStyle(document.querySelector('[role="dialog"] .bewegung')).backgroundPositionX,
      ) !== x,
    anfang,
  );
  await button(dialog, "Bewegung anhalten").click();
  const halt = await position();
  await pg.waitForTimeout(320);
  assert.equal(await position(), halt);
  await button(dialog, "Bild 4 von 4 anzeigen").click();
  assert.equal(await position(), 100);
  await button(dialog, "Gerät").click();
  assert.ok((await foto.boundingBox()).height > 200);
  assert.equal(await position(), 100);
  await button(dialog, "Nächste Übung").click();
  await check("hip_abduction", "ss-haa", 13);
  await dialog.getByRole("button", { name: /Nächstes Gerätefoto/ }).click();
  await check("hip_abduction", "ss-shb", 13);
  await button(dialog, "Nächste Übung").click();
  await check("bench_db", "lbr-of", 4);
  await button(dialog, "Nächste Übung").click();
  await check("chest_press_machine", "ss-cp", 4);
  await pg.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await pg.evaluate(() => localStorage.getItem("wilhelm-training-active")), null);
  assert.deepEqual(fehler, []);
  console.log("OK   Originalfoto neben Bewegung, Pause, Einzelbild und Modellwechsel im Plan");
  await ctx.close();
}

async function training(cardio) {
  const { pg, fehler, ctx } = await profil(cardio ? "block_c_lauf" : "seated_leg_curl", true);
  if (cardio) {
    await button(pg, "Vorschau").click();
    const dialog = pg.getByRole("dialog");
    const film = dialog.locator(".bewegung");
    assert.equal(await film.getAttribute("data-phasen"), "16");
    const name = () => film.evaluate((e) => getComputedStyle(e).animationName);
    assert.equal(await name(), "none");
    await button(dialog, "Bewegung abspielen").click();
    assert.equal(await name(), "geraete-runde");
    await button(dialog, "Bild 4 von 4 anzeigen").click();
    assert.equal(await name(), "none");
    assert.equal(await film.evaluate((e) => getComputedStyle(e).backgroundPositionX), "80%");
    await pg.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
  }
  await pg.getByTestId("start").click();
  await button(pg, "Überspringen").click();
  await pg.locator('figure .bewegung[data-phasen="16"]').waitFor();
  await pg.locator('figure img[src$="/symbio-runner.webp"]').waitFor();
  await pg.getByLabel("Aufwärmen beenden").click();
  const stage = pg.getByTestId("stage-order");
  await stage.locator(".bewegung").waitFor();
  await stage.getByRole("button", { name: /Originalfoto und Bewegung/ }).click();
  const foto = pg.getByRole("dialog").getByTestId("geraeteansicht").locator("img");
  await foto.waitFor();
  assert.equal(
    await foto.getAttribute("src"),
    "/geraete/life-fitness/" + (cardio ? "symbio-runner" : "ss-slc") + ".webp",
  );
  await pg.keyboard.press("Escape");
  await pg.getByRole("dialog").waitFor({ state: "hidden" });
  if (cardio) {
    await pg.getByLabel("Dauer in Minuten").fill("1");
    await button(pg, "Stoppuhr starten").click();
  } else {
    const feld = stage.locator(".set-active");
    await feld.getByLabel("Gewicht in kg", { exact: true }).fill("25");
    await feld.getByLabel("Wiederholungen", { exact: true }).fill("10");
    await feld.getByLabel("Wiederholungen", { exact: true }).press("Enter");
    await pg.getByRole("region", { name: "Satzpause" }).waitFor();
  }
  const ziel = cardio
    ? start.getTime() + 60000
    : await pg.evaluate(
        () => JSON.parse(localStorage.getItem("wilhelm-training-active")).rest.endsAt,
      );
  await pg.evaluate(() => {
    window.testToene.length = 0;
  });
  for (const s of [4, 3, 2, 1, 0]) {
    await pg.clock.setFixedTime(new Date(ziel - 1000 * s));
    await pg.waitForTimeout(400);
  }
  const toene = await pg.evaluate(() => window.testToene);
  assert.deepEqual(
    toene.map((t) => t[0]),
    klang,
  );
  assert.ok(toene.every((t) => t[1] === "running"));
  if (cardio) {
    await pg.getByText("Zeit erreicht", { exact: true }).waitFor();
    await button(pg, "Als erledigt markieren").waitFor();
  }
  console.log(
    "OK   3–2–1 und Schlussklang in laufendem Web Audio",
    cardio ? "am Zeitgerät" : "in der Satzpause",
  );
  if (!cardio) await diktat(pg);
  assert.deepEqual(fehler, []);
  await ctx.close();
}

// Das Betriebssystem liefert nach einem Tastaturdiktat normalen Eingabetext.
// Wir prüfen genau diesen Übergang, ohne Zugriff auf ein Mikrofon.
async function diktat(pg) {
  await button(pg, "Pause beenden").click();
  await pg.setViewportSize({ width: 320, height: 568 });
  const start = button(pg, "Satz diktieren");
  await start.waitFor();
  const passt = async (el) => {
    const r = await el.boundingBox();
    assert.ok(r && r.x >= 0 && r.x + r.width <= 320 && r.width >= 44 && r.height >= 44);
    assert.ok(await el.evaluate((e) => e.scrollWidth <= e.clientWidth));
  };
  await passt(pg.getByTestId("stage-order").locator(".bewegung").first());
  await passt(pg.getByTestId("satz-protokollieren"));
  await passt(start);
  const saetze = () => pg.evaluate(() => {
    const a = JSON.parse(localStorage.getItem("wilhelm-training-active"));
    return a.entries[a.session.items[a.currentIndex].id].filter((s) => !s.warmup && s.reps);
  });
  const vorher = await saetze();
  assert.equal(vorher.length, 1);
  const dialog = pg.getByRole("dialog", { name: "Satz diktieren" });
  const feld = dialog.getByRole("textbox");
  const ok = button(dialog, "Satz bestätigen und eintragen");
  await start.click();
  await feld.waitFor();
  await passt(feld);
  await passt(ok);
  await feld.fill("10 oder 12 mit 60 Kilo");
  assert.ok(await ok.isDisabled());
  await feld.fill("Zehn Wiederholungen mit 60 Kilo");
  await feld.press("Enter");
  assert.ok(await ok.isEnabled());
  await pg.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.deepEqual(await saetze(), vorher);
  await start.click();
  assert.equal(await feld.inputValue(), "");
  const eingabe = "Zwölf Wiederholungen mit 27,5 Kilo";
  await feld.fill(eingabe);
  await dialog.getByText("12 Wdh · 27,5 kg", { exact: true }).waitFor();
  await ok.click();
  await pg.getByRole("region", { name: "Satzpause" }).waitFor();
  const jetzt = await saetze();
  assert.equal(jetzt.length, 2);
  assert.equal(jetzt[1].reps, "12");
  assert.equal(jetzt[1].weight, "27.5");
  assert.ok(await pg.evaluate((text) => !JSON.stringify(localStorage).includes(text), eingabe));
  console.log("OK   Diktat bei 320 px, Abbruch, Bestätigung und Satzpause ohne gespeicherten Diktattext");
}

async function probe() {
  const { pg, fehler, ctx } = await profil();
  await pg.addInitScript(() => {
    // Genau die Situation, in der die alte Uhr stumm bis zum Ende zählte.
    window.AudioContext = class {
      state = "suspended";
      resume() { return Promise.reject(new Error("Web Audio gesperrt")); }
    };
    const play = HTMLMediaElement.prototype.play;
    window.proben = [];
    HTMLMediaElement.prototype.play = function () {
      const probe = { player: this, gestartet: false, fertig: false, sekunden: 0 };
      window.proben.push(probe);
      if (window.blockiert) return Promise.reject(new DOMException("Test", "NotAllowedError"));
      if (window.haengt) return new Promise(() => {});
      this.addEventListener("playing", () => { probe.gestartet = true; });
      this.addEventListener("timeupdate", () => {
        probe.sekunden = Math.max(probe.sekunden, this.currentTime);
      });
      this.addEventListener("ended", () => { probe.fertig = true; });
      // Auch den Inhalt der tatsächlich abgespielten Datei messen.
      probe.peak = fetch(this.src)
        .then((r) => r.arrayBuffer())
        .then((bytes) => new OfflineAudioContext(1, 1, 24000).decodeAudioData(bytes))
        .then((clip) => clip.getChannelData(0).reduce((max, v) => Math.max(max, Math.abs(v)), 0));
      return play.call(this);
    };
  });
  await pg.goto(url.origin + "/settings");
  const laut = pg.getByRole("group", { name: "Signalton-Lautstärke" });
  const start = button(pg, "Probehören");
  const stopp = pg.getByRole("button", { name: /^Stopp/ });
  await button(laut, "Laut").click();
  await start.click();
  await pg.waitForFunction(() => window.proben[0]?.fertig);
  await start.waitFor();
  const [lief, zeit, peak] = await pg.evaluate(async () => {
    const p = window.proben[0];
    return [p.gestartet, p.sekunden, await p.peak];
  });
  assert.ok(lief && zeit >= 3.7 && peak > 0.57 && peak < 0.59);
  assert.deepEqual(await pg.evaluate(() => window.testToene), []);
  console.log("OK   Hörprobe bei gesperrtem Web Audio über den Medienplayer abgespielt");

  // Ohne gestartete Wiedergabe weder stummer Countdown noch hängender Knopf.
  const meldung = pg.getByText(/Wiedergabe wurde blockiert/);
  await pg.evaluate(() => { window.blockiert = true; });
  await start.click();
  await meldung.waitFor();
  await pg.evaluate(() => { window.blockiert = false; window.haengt = true; });
  await start.click();
  await stopp.waitFor();
  assert.equal(await stopp.getByRole("timer").count(), 0);
  await meldung.waitFor();
  await start.click();
  await stopp.click();
  await start.waitFor();
  await start.click();
  await pg.evaluate(() => { window.haengt = false; });
  await button(laut, "Leise").click();
  await pg.waitForFunction(() => window.proben.at(-1)?.gestartet);
  const leise = await pg.evaluate(() => window.proben.at(-1).peak);
  assert.ok(leise > 0.14 && leise < 0.15);
  await button(laut, "Aus").click();
  assert.ok(await start.isDisabled());
  assert.ok(await pg.evaluate(() => window.proben.every((p) => p.player.paused && !p.player.src)));
  await pg.reload();
  await laut.waitFor();
  assert.equal(await button(laut, "Aus").getAttribute("aria-pressed"), "true");
  assert.deepEqual(fehler, []);
  console.log("OK   Blockade, Stillstand, Stopp, Wechsel der Stufe, Stummschalten und Neuladen");
  await ctx.close();
}

try {
  browser = await chromium.launch({
    executablePath: process.env.PW_CHROMIUM || "/opt/pw-browsers/chromium",
  });
  if (!process.argv.includes("--nur-tonprobe")) {
    await vorschau();
    await training(true);
    await training(false);
  }
  await probe();
} finally {
  await browser?.close();
  server?.kill("SIGTERM");
}
