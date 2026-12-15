import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { satzDiktat } from "@/lib/satzdiktat";

describe("Satz diktieren", () => {
  test("Wiederholungen vor oder nach dem Gewicht, Zahlwörter und Ziffern", () => {
    for (const text of [
      "Zehn Wiederholungen mit 60 Kilo",
      "ZEHN Wiederholungen mit sechzig Kilogramm.",
      "60 kg, 10 Wdh.",
      "Mit 60 Kilos zehn Wiederholungen",
      "60kg mal 10",
      "Zehnmal 60 kg",
      "10 × 60 kg",
      "10x60kg",
      "60 Kilo für zehn Wiederholungen",
      "10 mit sechzig Kilogramm",
    ]) {
      assert.deepEqual(satzDiktat(text, true), { weight: "60", reps: "10" }, text);
    }
  });

  test("Kommawerte bleiben exakt, keine Rundung oder Verdoppelung", () => {
    for (const text of [
      "Zwölf Wiederholungen mit zweiundzwanzig Komma fünf Kilo je Hantel",
      "12 mal 22,5 kg pro Hantel",
      "22.50kg mit 12 Wiederholungen",
      "22,5 Kilogramm und zwölf Wdh",
    ]) {
      assert.deepEqual(satzDiktat(text, true, true), { weight: "22.5", reps: "12" }, text);
    }
    assert.deepEqual(satzDiktat("Acht Wdh mit einundachtzig Komma fünfundzwanzig Kilo", true), {
      weight: "81.25",
      reps: "8",
    });
    assert.deepEqual(satzDiktat("3 Komma null fünf kg, eine Wiederholung", true), {
      weight: "3.05",
      reps: "1",
    });
    assert.deepEqual(satzDiktat("einhundertfünfzig Kilo, dreißig Wiederholungen", true), {
      weight: "150",
      reps: "30",
    });
  });

  test("Bei Körpergewicht sind Wiederholungen allein genug", () => {
    assert.deepEqual(satzDiktat("Fünfzehn Wiederholungen", false), { weight: "", reps: "15" });
    assert.equal(satzDiktat("Fünfzehn Wiederholungen", true), null);
    assert.equal(satzDiktat("10 mit 20 kg je Hantel", true, false), null);
  });

  test("Unvollständige, widersprüchliche und unklare Ansagen liefern keine Vorschau", () => {
    for (const text of [
      "",
      "60",
      "60 kg",
      "10 mal 60",
      "60 10",
      "10 oder 12 mit 60 kg",
      "10 mit 60 kg und 8 mit 60 kg",
      "12 Wdh mit 6 kg nein 60 kg",
      "10 Wdh mit 60 Pfund",
      "Gewicht 70 kg, 30 Sekunden",
      "10 Wiederholungen mit minus 30 Kilo",
      "10 mit -60kg",
      "-10 mit 60 kg",
      "0 mal 60 kg",
      "10 mit 0 kg",
      "5,5 Wdh mit 10kg",
      "Zehn mal 60,555 kg",
      "10 mit 1.000 kg",
      "10 mit 60 Kilo insgesamt",
      "10 mit 50 und 60 kg",
      "Wie viele Wiederholungen mit 60 Kilo?",
      "10 mal 12 Kilo RIR 2",
      "9".repeat(150) + " Wdh mit 60 kg",
    ]) {
      assert.equal(satzDiktat(text, false), null, text);
    }
  });
});
