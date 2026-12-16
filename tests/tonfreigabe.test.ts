import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { beepEnd, getCueVolume, setCueVolume, stoppeToene } from "../lib/beep";
import { countdownVibration, setTrainingVibration, success, tap } from "../lib/haptics";
import { medienBereit, probeWav } from "../lib/tonprobe";
import { hoereEinenSatz, sprachErkennung } from "../lib/voice";

function ersetze(t: TestContext, name: string, value: unknown) {
  const alt = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { value, configurable: true });
  t.after(() => {
    if (alt) Object.defineProperty(globalThis, name, alt);
    else Reflect.deleteProperty(globalThis, name);
  });
}

test("Der optionale Medien-Endton klingt exakt wie das Ende der Hörprobe", () => {
  const kurz = Buffer.from(probeWav(1, true));
  const probe = Buffer.from(probeWav(1));
  assert.equal(kurz.length, 44 + 750 * 24 * 2);
  assert.deepEqual(kurz.subarray(44), probe.subarray(44 + 3000 * 24 * 2));
});

test("Audio kann aufwachen, bei blockiertem Player ausweichen und bei Abbruch stumm bleiben", async t => {
  const vorher = getCueVolume();
  const takte: number[] = [];
  let blockiert = true;
  let versuche = 0;
  const warten = () => new Promise(resolve => setImmediate(resolve));
  class Kontext {
    state = "suspended";
    currentTime = 0;
    destination = {};
    async resume() {
      await Promise.resolve();
      this.state = "running";
    }
    createOscillator() {
      return {
        frequency: { value: 0 }, connect() {}, stop() {},
        start(zeit: number) { takte.push(zeit); },
      };
    }
    createGain() {
      return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} };
    }
  }
  class Player {
    onplaying?: () => void;
    onended?: () => void;
    pause() {}
    removeAttribute() {}
    load() {}
    async play() {
      versuche++;
      if (blockiert) throw new Error("NotAllowedError");
      this.onplaying?.();
      this.onended?.();
    }
  }
  ersetze(t, "window", { AudioContext: Kontext, setTimeout, clearTimeout });
  ersetze(t, "Audio", Player);
  try {
    setCueVolume(1);
    beepEnd();
    await warten();
    assert.deepEqual(takte, [0, 0.2, 0.4]);
    assert.equal(versuche, 0);
    takte.length = 0;
    beepEnd(true);
    await warten();
    assert.equal(medienBereit(), false);
    assert.deepEqual(takte, [0, 0.2, 0.4]);
    takte.length = 0;
    beepEnd(true);
    stoppeToene();
    await warten();
    assert.deepEqual(takte, []);
    blockiert = false;
    beepEnd(true);
    await warten();
    assert.equal(medienBereit(), true);
    assert.deepEqual(takte, []);
    setCueVolume(0);
    beepEnd(true);
    assert.equal(versuche, 3);
    assert.deepEqual(takte, []);
  } finally {
    stoppeToene();
    setCueVolume(vorher);
  }
});

test("Vibrationsmuster unterscheiden Satz, Abschluss und Countdown und lassen sich abschalten", t => {
  const muster: (number | number[])[] = [];
  ersetze(t, "navigator", { vibrate: (p: number | number[]) => muster.push(p) });
  for (const signal of ["tick", "start", "ende"] as const) countdownVibration(signal);
  tap("satz");
  success();
  assert.deepEqual(muster, [80, 190, [230, 110, 340], [65, 55, 110], [90, 75, 140, 75, 260]]);
  setTrainingVibration(false);
  try {
    tap("satz");
    countdownVibration("ende");
    success();
    assert.deepEqual(muster.slice(5), [0]);
  } finally {
    setTrainingVibration(true);
  }
  tap();
  assert.equal(muster[6], 15);
});

test("Fehlende oder blockierte Vibration hält die App nicht an", t => {
  const geraet: { vibrate?: () => void } = {};
  ersetze(t, "navigator", geraet);
  assert.doesNotThrow(success);
  geraet.vibrate = () => { throw new Error("verweigert"); };
  assert.doesNotThrow(() => countdownVibration("ende"));
});

test("Diktat respektiert Seitenberechtigung, Abbruch, Hintergrund und das erste Endergebnis", t => {
  const ausgaben: (string | null)[] = [];
  const seite = { pathname: "/" };
  let erlaubt = false;
  let versuche = 0;
  let beendet = 0;
  let liefere: (text: string, isFinal?: boolean) => void;
  class Mikro {
    lang = "";
    continuous = true;
    interimResults = true;
    onresult?: (ereignis: unknown) => void;
    start() {
      assert.equal(this.lang, "de-DE");
      assert.equal(this.continuous, false);
      assert.equal(this.interimResults, false);
      versuche++;
      const callback = this.onresult;
      liefere = (transcript, isFinal = true) => callback?.({ results: [{ isFinal, 0: { transcript } }] });
    }
    abort() { beendet++; }
  }
  const fenster = Object.assign(new EventTarget(), {
    isSecureContext: true, setTimeout, clearTimeout, webkitSpeechRecognition: Mikro,
  });
  ersetze(t, "window", fenster);
  ersetze(t, "location", seite);
  ersetze(t, "document", Object.assign(new EventTarget(), {
    featurePolicy: { allowsFeature: (name: string) => erlaubt && name === "microphone" },
  }));
  const start = () => hoereEinenSatz(text => ausgaben.push(text));
  assert.equal(sprachErkennung(), undefined);
  seite.pathname = "/workout";
  assert.throws(start);
  erlaubt = true;
  assert.equal(sprachErkennung(), Mikro);
  assert.equal(versuche, 0);
  const abbrechen = start();
  abbrechen();
  liefere!("nach Abbruch");
  assert.deepEqual(ausgaben, []);
  start();
  document.dispatchEvent(new Event("visibilitychange"));
  liefere!("zu spät");
  assert.deepEqual(ausgaben, [null]);
  start();
  liefere!("Teil", false);
  liefere!("  zehn Wiederholungen  ");
  liefere!("zweiter Satz");
  assert.deepEqual(ausgaben, [null, "zehn Wiederholungen"]);
  assert.equal(beendet, 3);
});
