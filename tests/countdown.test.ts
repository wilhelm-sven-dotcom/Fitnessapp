import { test } from "node:test";
import assert from "node:assert/strict";
import { absenkDauer, countdownSchritt } from "../lib/countdown";
import { beep, beepEnd, getCueVolume, primeAudio, setCueVolume, stoppeToene } from "../lib/beep";
import { playerState, setVolume, type PlayerState } from "../lib/spotify";
import { spotifyCountdown } from "../lib/spotify-countdown";

test("Pause, zeitgesteuerter Satz, Aufwärmen und Probe geben genau 3–2–1 und Ende aus", () => {
  for (const art of ["pause", "uebung", "aufwaermen", "probe", "wechsel"] as const) {
    const zeiten = [6, 5, 4, 3, 3, 2, 1, 0, 0];
    const signale = zeiten.map((rest, i) => countdownSchritt(zeiten[i - 1] ?? null, rest, art));
    assert.deepEqual(signale.filter(Boolean), [
      "tick",
      "tick",
      "tick",
      art === "wechsel" ? "start" : "ende",
    ]);
  }
  assert.equal(countdownSchritt(11, 10, "pause"), "zehn");
  assert.equal(countdownSchritt(11, 10, "uebung"), null);
});

test("Kein Nachspielen nach Neuladen, Vorspulen, Verlängern oder Wiederaufnahme", () => {
  assert.equal(countdownSchritt(null, 0, "pause"), null);
  assert.equal(countdownSchritt(18, 3, "pause"), null);
  assert.equal(countdownSchritt(0, 15, "pause"), null);
  assert.equal(countdownSchritt(null, 2, "aufwaermen"), null);
  assert.equal(countdownSchritt(17, 0, "uebung"), "ende");
});

test("Musikabsenkung beginnt einmal bei 5 s oder nach einer kurzen Unterbrechung, nie bei der Probe", () => {
  assert.equal(absenkDauer(6, 5, "pause"), 6800);
  assert.equal(absenkDauer(5, 4, "pause"), 0);
  assert.equal(absenkDauer(null, 4, "uebung"), 5800);
  assert.equal(absenkDauer(8, 3, "aufwaermen"), 4800);
  assert.equal(absenkDauer(4, 3, "wechsel"), 4800);
  assert.equal(absenkDauer(null, 4, "probe"), 0);
  assert.equal(absenkDauer(8, 0, "pause"), 0);
});

test("Lokale Web-Audio-Folge mit längeren Pulsen, steigendem Countdown, fallendem Schluss und echter Stummschaltung", () => {
  const alt = Object.getOwnPropertyDescriptor(globalThis, "window");
  const vorher = getCueVolume();
  const frequenzen: number[] = [];
  const pegel: number[] = [];
  const zeiten: number[] = [];
  class Audio {
    state = "running";
    currentTime = 0;
    destination = {};
    createOscillator() {
      return {
        frequency: { value: 0 },
        connect() {},
        start(t: number) {
          frequenzen.push(this.frequency.value);
          zeiten.push(t);
        },
        stop() {},
      };
    }
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime(v: number) {
            if (v > 0) pegel.push(v);
          },
        },
        connect() {},
      };
    }
  }
  try {
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { AudioContext: Audio },
    });
    setCueVolume(3);
    assert.equal(primeAudio(), true);
    beep(3);
    beep(2);
    beep(1);
    beepEnd();
    assert.deepEqual(frequenzen, [1175, 1175, 1397, 1397, 1568, 1568, 1760, 1397, 1046]);
    assert.deepEqual(zeiten.slice(-3), [0, 0.2, 0.4]);
    assert.ok(pegel.length === 9 && pegel.every((p) => p <= 0.82));
    setCueVolume(0.5);
    beep(3);
    assert.ok(pegel[9] < pegel[0]);
    setCueVolume(0);
    beep(1);
    beepEnd();
    assert.equal(frequenzen.length, 11);
    assert.equal(primeAudio(), false);
  } finally {
    stoppeToene();
    setCueVolume(vorher);
    if (alt) Object.defineProperty(globalThis, "window", alt);
    else Reflect.deleteProperty(globalThis, "window");
  }
});

function spotifyTest(veraenderung: Partial<PlayerState> = {}) {
  const geraet: PlayerState = {
    volumePercent: 80,
    deviceId: "A",
    isPlaying: true,
    supportsVolume: true,
    ...veraenderung,
  };
  const gesetzt: [string, number][] = [];
  const api = {
    token: async () => "test",
    state: async () => ({ ...geraet }),
    volume: async (_token: string, level: number, id: string) => {
      gesetzt.push([id, level]);
      geraet.volumePercent = level;
      return true;
    },
  };
  return { geraet, gesetzt, api };
}

test("Überlappende Countdowns senken nur einmal ab und stellen einmal am selben Gerät zurück", async () => {
  const { api, gesetzt } = spotifyTest();
  const musik = spotifyCountdown(api);
  await Promise.all([musik.duckFor(5000), musik.duckFor(6000)]);
  await musik.duckFor(7000);
  await Promise.all([musik.restore(), musik.restore()]);
  await musik.restore();
  assert.deepEqual(gesetzt, [
    ["A", 32],
    ["A", 80],
  ]);
});

test("Die Spotify-Lautstärke kehrt auch ohne weiteren Nutzereingriff zurück", async () => {
  const { api, gesetzt } = spotifyTest();
  const musik = spotifyCountdown(api);
  await musik.duckFor(60);
  assert.deepEqual(gesetzt, [["A", 32]]);
  await new Promise((resolve) => setTimeout(resolve, 85));
  assert.deepEqual(gesetzt, [
    ["A", 32],
    ["A", 80],
  ]);
});

test("Eigene Lautstärke sowie Gerätewechsel werden auch nach Countdown-Abbruch respektiert", async () => {
  for (const neu of [
    { volumePercent: 17 },
    { volumePercent: 60 },
    { deviceId: "B" },
    { supportsVolume: false },
  ]) {
    const { api, geraet, gesetzt } = spotifyTest();
    const musik = spotifyCountdown(api);
    await musik.duckFor(4000);
    Object.assign(geraet, neu);
    await musik.duckFor(0);
    assert.deepEqual(gesetzt, [["A", 32]]);
  }
});

test("Ohne aktives, steuerbares und ausreichend lautes Gerät wird nichts verstellt", async () => {
  for (const neu of [
    { volumePercent: 20 },
    { volumePercent: null },
    { deviceId: null },
    { isPlaying: false },
    { supportsVolume: false },
  ]) {
    const { api, gesetzt } = spotifyTest(neu);
    const musik = spotifyCountdown(api);
    await musik.duckFor(5000);
    await musik.restore();
    assert.deepEqual(gesetzt, []);
  }
});

test("Abbruch noch vor dem Absenken verhindert einen verspäteten Schreibzugriff", async () => {
  const { api, gesetzt } = spotifyTest();
  const musik = spotifyCountdown(api);
  await Promise.all([musik.duckFor(5000), musik.restore()]);
  assert.deepEqual(gesetzt, []);
});

test("Abbruch während des Schreibzugriffs wartet auf Erfolg und stellt danach sicher zurück", async () => {
  const { api, gesetzt } = spotifyTest();
  let gestartet!: () => void;
  let freigabe!: () => void;
  const start = new Promise<void>((r) => {
    gestartet = r;
  });
  const weiter = new Promise<void>((r) => {
    freigabe = r;
  });
  const musik = spotifyCountdown({
    ...api,
    volume: async (...args) => {
      gestartet();
      await weiter;
      return api.volume(...args);
    },
  });
  const laufend = musik.duckFor(5000);
  await start;
  const ende = musik.restore();
  freigabe();
  await Promise.all([laufend, ende]);
  assert.deepEqual(gesetzt, [
    ["A", 32],
    ["A", 80],
  ]);
});

test("Beim Wiederherstellen nach einem Netzfehler wird das Gerät erneut geprüft", async () => {
  const { api, gesetzt } = spotifyTest();
  let anfragen = 0;
  const musik = spotifyCountdown({
    ...api,
    state: async () => (++anfragen === 2 ? null : api.state()),
  });
  await musik.duckFor(3000);
  await musik.restore();
  assert.equal(anfragen, 3);
  assert.deepEqual(gesetzt, [
    ["A", 32],
    ["A", 80],
  ]);
});

test("Die Spotify-API adressiert nur ein explizit unterstütztes Gerät mit einer konkreten ID", async () => {
  const alt = globalThis.fetch;
  const anfragen: string[] = [];
  try {
    globalThis.fetch = async (input) => {
      anfragen.push(String(input));
      return Response.json({ is_playing: true, device: { id: "A/B", volume_percent: 67 } });
    };
    const zustand = await playerState("test");
    assert.equal(zustand?.deviceId, "A/B");
    assert.equal(zustand?.supportsVolume, false);
    assert.equal(await setVolume("test", 163, "A/B"), false);
    assert.equal(await setVolume("test", 24, ""), false);
    assert.equal(await setVolume("test", 24, "A/B"), true);
    assert.equal(anfragen.length, 2);
    assert.match(anfragen[1], /volume_percent=24&device_id=A%2FB$/);
  } finally {
    globalThis.fetch = alt;
  }
});
