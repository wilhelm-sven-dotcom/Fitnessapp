import test from "node:test";
import assert from "node:assert/strict";
import {
  aktuellerPuls, erholungsTipp, mitPuls, pulsVerlauf, sensorPuls, uhrPuls, type Pulswert,
} from "../lib/puls";
import { verbindePuls } from "../lib/pulssensor";

const messung = (...bytes: number[]) => new DataView(new Uint8Array(bytes).buffer);
const uhr = (bpm: number, sek: number): Pulswert => ({ bpm, zeit: sek * 1000, quelle: "uhr", pauseId: "a" });
const sensor = (bpm: number, sek: number): Pulswert => ({ ...uhr(bpm, sek), quelle: "sensor" });

test("Pulswerte aus Eingabe oder Standarddienst, einschließlich 16 Bit, Kontakt und Zusatzfeldern", () => {
  assert.equal(uhrPuls(" 112 "), 112);
  for (const wert of ["0", "6", "na", "2e2", "100.45", "261", "-105", ""]) assert.equal(uhrPuls(wert), undefined);
  assert.equal(sensorPuls(messung(0, 120)), 120);
  assert.equal(sensorPuls(messung(1, 0, 1)), 256);
  assert.equal(sensorPuls(messung(6, 116)), 116);
  assert.equal(sensorPuls(messung(25, 115, 0, 2, 0, 32, 1)), 115);
  for (const fehler of [null, messung(4, 115), messung(1, 100), messung(0, 0),
    messung(8, 131), messung(16, 110, 0), messung(0), messung(1, 5, 1)]) {
    assert.equal(sensorPuls(fehler), undefined);
  }
});

test("Alte, fehlende und in der Zukunft liegende Messungen gelten nie als aktueller Puls", () => {
  assert.equal(aktuellerPuls([], 0), undefined);
  assert.equal(aktuellerPuls([uhr(100, 1)], 0), undefined);
  assert.equal(aktuellerPuls([sensor(100, 1)], 10_999)?.bpm, 100);
  assert.equal(aktuellerPuls([sensor(100, 1)], 11_000), undefined);
  assert.equal(aktuellerPuls([uhr(100, 1)], 35_999)?.bpm, 100);
  assert.equal(aktuellerPuls([uhr(100, 1)], 36_000), undefined);
});

test("Zwei Uhrenwerte mit Abstand aus derselben Pause und Quelle werden verglichen", () => {
  const reihe = [uhr(140, 0), uhr(109, 21)];
  assert.deepEqual(pulsVerlauf(reihe, "a", 22000), { von: 140, bis: 109, trend: "fällt", sek: 21 });
  assert.equal(pulsVerlauf(reihe, "b", 22000), undefined);
  assert.equal(pulsVerlauf(reihe, "a", 56000), undefined);
  assert.equal(pulsVerlauf([uhr(140, 0), uhr(135, 9)], "a", 9000), undefined);
  assert.equal(pulsVerlauf([uhr(140, 0), uhr(121, 92)], "a", 92000), undefined);
  assert.equal(pulsVerlauf([sensor(140, 0), uhr(123, 30)], "a", 30000), undefined);
  assert.equal(pulsVerlauf([uhr(140, 0), uhr(143, 30)], "a", 30000)?.trend, "ähnlich");
  assert.deepEqual(mitPuls(reihe, { ...uhr(91, 24), pauseId: "b" }), [{ ...uhr(91, 24), pauseId: "b" }]);
  assert.deepEqual(mitPuls(reihe, sensor(112, 23)), [sensor(112, 23)]);
});

test("Die Sensorreihe ist zeitlich begrenzt, geglättet und wird bei Lücken neu begonnen", () => {
  let reihe: Pulswert[] = [];
  for (let i = 0; i <= 30; i++) reihe = mitPuls(reihe, sensor(i === 30 ? 210 : i < 10 ? 120 : 100, i));
  assert.deepEqual(pulsVerlauf(reihe, "a", 30_000), { von: 120, bis: 100, trend: "fällt", sek: 26 });
  assert.equal(mitPuls(reihe, sensor(101, 30.2)).length, reihe.length);
  assert.deepEqual(mitPuls(reihe, sensor(111, 40)), [sensor(111, 40)]);
  for (let i = 31; i < 360; i++) reihe = mitPuls(reihe, sensor(99, i));
  assert.ok(reihe.length <= 91);
});

test("Atemgefühl, Pulsentwicklung und Restzeit statt Pulsgrenze oder automatischem Start", () => {
  const fallend = pulsVerlauf([uhr(140, 0), uhr(107, 40)], "a", 40000);
  const steigend = pulsVerlauf([uhr(107, 0), uhr(140, 40)], "a", 40000);
  assert.match(erholungsTipp("schwer", undefined, 0), /30 Sekunden/);
  assert.match(erholungsTipp("schwer", fallend, 20), /30 Sekunden/);
  assert.doesNotMatch(erholungsTipp("schwer", fallend, 75), /30 Sekunden/);
  assert.match(erholungsTipp("ruhig", steigend, 0), /30 Sekunden/);
  assert.match(erholungsTipp("ruhig", fallend, 10), /bereit/);
  assert.match(erholungsTipp(undefined, fallend, 10), /Atmung/);
});

test("Am leichten Tag erst kurz vor Ende ohne klare Erholung mehr Zeit anbieten", () => {
  const fallend = pulsVerlauf([uhr(140, 0), uhr(107, 40)], "a", 40000);
  assert.match(erholungsTipp(undefined, undefined, 0, true), /30 Sekunden/);
  assert.doesNotMatch(erholungsTipp(undefined, undefined, 31, true), /30 Sekunden/);
  assert.doesNotMatch(erholungsTipp(undefined, undefined, 0, false), /30 Sekunden/);
  assert.doesNotMatch(erholungsTipp("ruhig", undefined, 0, true), /30 Sekunden/);
  assert.doesNotMatch(erholungsTipp(undefined, fallend, 0, true), /30 Sekunden/);
});

function bluetooth() {
  const aufrufe: string[] = [];
  const kanal = Object.assign(new EventTarget(), {
    value: messung(0, 119),
    async startNotifications() { aufrufe.push("start"); },
    async stopNotifications() { aufrufe.push("stop"); },
  });
  const geraet = Object.assign(new EventTarget(), {
    gatt: {
      async connect() { aufrufe.push("verbinden"); return this; },
      disconnect() { aufrufe.push("trennen"); },
      async getPrimaryService(name: string) {
        aufrufe.push(name);
        return { async getCharacteristic(id: string) { aufrufe.push(id); return kanal; } };
      },
    },
  });
  const adapter = {
    async requestDevice(optionen: unknown) {
      assert.deepEqual(optionen, { filters: [{ services: ["heart_rate"] }] });
      return geraet;
    },
  };
  return { aufrufe, geraet, adapter, kanal };
}

test("Standarddienst wird nur nach Auswahl abonniert, Trennung beendet auch den Listener", async () => {
  for (const manuell of [true, false]) {
    const { geraet, adapter, aufrufe, kanal } = bluetooth();
    const ctrl = new AbortController();
    const werte: (number | undefined)[] = [];
    let abbruch = 0;
    await verbindePuls(adapter, ctrl.signal, bpm => werte.push(bpm), () => abbruch++);
    assert.deepEqual(aufrufe, ["verbinden", "heart_rate", "heart_rate_measurement", "start"]);
    kanal.dispatchEvent(new Event("characteristicvaluechanged"));
    kanal.value = messung(4, 120);
    kanal.dispatchEvent(new Event("characteristicvaluechanged"));
    if (manuell) ctrl.abort();
    geraet.dispatchEvent(new Event("gattserverdisconnected"));
    ctrl.abort();
    kanal.dispatchEvent(new Event("characteristicvaluechanged"));
    assert.deepEqual(werte, [119, undefined]);
    assert.deepEqual(aufrufe.slice(4), ["stop", "trennen"]);
    assert.equal(abbruch, manuell ? 0 : 1);
  }
});

test("Späte Geräteauswahl nach Schließen baut keine Verbindung auf", async () => {
  const { adapter, aufrufe } = bluetooth();
  const ctrl = new AbortController();
  const fertig = verbindePuls(adapter, ctrl.signal, () => assert.fail(), () => assert.fail());
  ctrl.abort();
  await fertig;
  assert.deepEqual(aufrufe, []);
});

test("Fehlgeschlagene Anmeldung am Sensor hinterlässt keine Verbindung", async () => {
  const { adapter, kanal, aufrufe } = bluetooth();
  kanal.startNotifications = async () => { throw Error("Abbruch"); };
  await assert.rejects(verbindePuls(adapter, new AbortController().signal, () => assert.fail(), () => assert.fail()));
  assert.deepEqual(aufrufe.slice(-2), ["stop", "trennen"]);
  kanal.dispatchEvent(new Event("characteristicvaluechanged"));
});
