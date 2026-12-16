import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { watchCode, watchKanal, watchText, watchVorschlag } from "../lib/watch-satz";
import { satzDiktat } from "../lib/satzdiktat";

test("Der Empfangscode hat 192 Zufallsbits und nur sein Hash bestimmt den Kanal", async () => {
  const code = watchCode();
  assert.match(code, /^[0-9a-f]{48}$/);
  assert.notEqual(watchCode(), code);
  const kanal = await watchKanal(code);
  assert.equal(kanal, "spotter-watch-" + createHash("sha256").update(code).digest("hex"));
  assert.equal(kanal.includes(code), false);
  await assert.rejects(() => watchKanal("test"));
});

test("Nur frische, vollständige Werte und jede Nachricht höchstens einmal prüfen", () => {
  const gesehen = new Set<string>();
  const jetzt = Date.now();
  const daten = { id: randomUUID(), ts: jetzt, weight: "47.5", reps: "12" };
  for (const kaputt of [{ id: "1" }, { weight: 5 }, { weight: "50 kg" }, { reps: "-1" }, { reps: "0" },
    { weight: "0" }, { weight: "10.000" }, { reps: "1e2" }, { ts: jetzt + 32_000 }, { ts: jetzt - 32_000 }])
    assert.equal(watchVorschlag({ ...daten, ...kaputt }, gesehen, jetzt), null);
  const satz = watchVorschlag({ ...daten, notiz: "privat" }, gesehen, jetzt)!;
  assert.deepEqual(satz, { weight: "47.5", reps: "12" });
  assert.equal(watchVorschlag(daten, gesehen, jetzt), null);
  assert.deepEqual(satzDiktat(watchText(satz), true), satz);
});

test("Ohne Gewichtsangabe ist nur ein Satz mit Körpergewicht eindeutig", () => {
  const wert = { weight: "", reps: "10" };
  assert.deepEqual(satzDiktat(watchText(wert), false), wert);
  assert.equal(satzDiktat(watchText(wert), true), null);
});
