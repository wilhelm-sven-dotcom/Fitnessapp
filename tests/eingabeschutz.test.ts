import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { eingabeHinweis } from "@/lib/eingabeschutz";
import { satz, warm } from "./helfer";

const vorher = { weight: "50", reps: "" };
const vergleich = [warm(15), satz(50, 12), satz(52.5, 10), satz(50, 10)];

describe("Eingabeschutz", () => {
  it("prüft die Last bereits vor der ersten Wiederholung, auch ohne Verlauf", () => {
    const hinweis = eingabeHinweis({ weight: "500", reps: "" }, { vorher });
    assert.match(hinweis!.text, /500 kg.*50 kg/);
    assert.equal(hinweis?.feld, "weight");
    assert.equal(hinweis?.ungueltig, undefined);
    assert.equal(eingabeHinweis(satz(500, 10), { vorher, bestaetigt: "500" }), undefined);
    assert.equal(eingabeHinweis(satz(500, 120), { vorher, bestaetigt: "500" })?.feld, "reps");
  });
  it("vergleicht mit den eigenen Arbeitssätzen und prüft auch einen gemeinsamen Diktatentwurf", () => {
    const hinweis = eingabeHinweis(satz(150, 100), { vorher, vergleich });
    assert.match(hinweis!.text, /150 kg.*50 kg.*100 Wiederholungen/);
    assert.equal(eingabeHinweis(satz(5, 10), { vorher, vergleich })?.feld, "weight");
    assert.equal(eingabeHinweis(satz(5, 10), { vorher: warm(5), vergleich }), undefined);
    assert.equal(eingabeHinweis(satz(52.5, 10), { vorher, vergleich }), undefined);
    assert.equal(eingabeHinweis(satz(20, 40), { vorher, vergleich }), undefined);
    assert.match(eingabeHinweis(satz(125, 8), { vorher, hantel: true })!.text, /je Hantel/);
  });
  it("erkennt Tippfehler bei Korrekturen und lässt eine Herabsetzung des falschen Werts zu", () => {
    const kontext = { vorher: satz(50, 10), korrektur: true };
    assert.equal(eingabeHinweis(satz(500, 10), kontext)?.feld, "weight");
    assert.equal(eingabeHinweis(satz(50, 10), { ...kontext, vorher: satz(500, 10) }), undefined);
    assert.equal(eingabeHinweis(satz(50, 100), kontext)?.feld, "reps");
    assert.equal(eingabeHinweis(satz("", 120), { ...kontext, zeit: true }), undefined);
    assert.match(eingabeHinweis(satz("", 1200), { ...kontext, zeit: true })!.text, /Sekunden/);
  });
  it("verhindert auch per Bestätigung negative, gebrochene oder ungültige Einträge", () => {
    for (const wert of [satz(-2, 10), satz("1e2", 7), satz("1.625", 5), satz(50, 0), satz(50, -1), satz(50, 1.5)])
      assert.equal(eingabeHinweis(wert, { vorher })?.ungueltig, true);
    assert.equal(eingabeHinweis(satz(51.25, 10), { vorher }), undefined);
    assert.equal(eingabeHinweis(satz("", 14), { vorher }), undefined);
  });
});
