import { test } from "node:test";
import assert from "node:assert/strict";
import { TON_STUFEN } from "../lib/beep";
import { probeWav } from "../lib/tonprobe";

test("Die Hörprobe spielt alle neun Töne direkt als Mono-PCM mit kurzen Pausen", () => {
  const wav = Buffer.from(probeWav(1));
  assert.equal(wav.toString("ascii", 0, 4), "RIFF");
  assert.equal(wav.toString("ascii", 8, 16), "WAVEfmt ");
  assert.equal(wav.readUInt32LE(4), wav.length - 8);
  assert.equal(wav.readUInt16LE(20), 1);
  assert.equal(wav.readUInt16LE(22), 1);
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.readUInt16LE(34), 16);
  assert.equal(wav.readUInt32LE(40), wav.length - 44);
  assert.equal(wav.length, 44 + 3750 * 24 * 2);
  const wert = (index: number) => wav.readInt16LE(44 + index * 2);
  // Tonhöhen unabhängig von der Synthese anhand der Nulldurchgänge messen.
  for (const [ms, hz] of [
    [0, 1175], [165, 1175], [1000, 1397], [1165, 1397], [2000, 1568], [2165, 1568],
    [3000, 1760], [3200, 1397], [3400, 1046],
  ]) {
    let steigend = 0;
    for (let i = 24 * ms; i < 24 * (ms + 100); i++) {
      if (wert(i) <= 0 && wert(i + 1) > 0) steigend++;
    }
    assert.ok(Math.abs(steigend * 10 - hz) <= 10, `${ms} ms, ${hz} Hz`);
  }
  for (const ms of [125, 350, 1150, 1300, 2130, 2500, 3170, 3380, 3710]) {
    assert.ok(wav.subarray(44 + 48 * ms, 44 + 48 * (ms + 10)).every((v) => v === 0));
  }
});

test("Auch ohne regelbares Elementvolumen unterscheiden sich alle Stufen, Aus ist still", () => {
  let letzter = -1;
  for (const { value } of TON_STUFEN) {
    const wav = Buffer.from(probeWav(value));
    let peak = 0;
    for (let i = 44; i < wav.length; i += 2) peak = Math.max(peak, Math.abs(wav.readInt16LE(i)));
    assert.equal(peak, Math.round(Math.min(0.82, 0.29 * value) * 32767));
    assert.ok(peak > letzter);
    letzter = peak;
  }
});
