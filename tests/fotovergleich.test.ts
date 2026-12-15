import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fotoPaar, fotoZeitraum, type Foto } from "@/lib/fotovergleich";

function bild(tag: number, ansicht?: Foto["photoView"], stunde = 13): Foto {
  return {
    date: new Date(2026, 2, tag, stunde).toISOString(),
    photoView: ansicht,
    photoId: tag + "-" + stunde,
  };
}
describe("Automatischer Fotovergleich", () => {
  it("vergleicht frühestes und letztes Bild der gleichen Ansicht trotz neuerer anderer Perspektive", () => {
    const fotos = [
      bild(1, "back"),
      bild(2, "front"),
      bild(9, "front"),
      bild(26, "front"),
      bild(28, "right"),
    ];
    const p = fotoPaar([...fotos].reverse(), "anfang");
    assert.equal(p?.a, fotos[1]);
    assert.equal(p?.b, fotos[3]);
    assert.equal(fotoPaar(fotos, "vorher")?.a, fotos[2]);
    assert.equal(fotoPaar(fotos.slice(-2), "anfang"), null);
  });
  it("sucht ungefähr vier Wochen Abstand, zeigt aber den echten Abstand an", () => {
    const fotos = [bild(1), bild(9), bild(27), bild(38)];
    const p = fotoPaar(fotos, "vier")!;
    assert.equal(p.a, fotos[1]);
    assert.equal(fotoZeitraum(p.a, p.b), "29 Tage");
    assert.equal(fotoZeitraum(bild(2), bild(30)), "4 Wochen");
    assert.equal(fotoZeitraum(bild(1), bild(1, "front", 16)), "Am selben Tag");
  });
  it("mischt unbekannte und bekannte Blickwinkel nur auf ausdrückliche Auswahl", () => {
    const fotos = [bild(1), bild(2, "left"), bild(3, "right")];
    const wahl = { a: fotos[0].photoId, b: fotos[2].photoId };
    assert.equal(fotoPaar(fotos, "anfang"), null);
    assert.equal(fotoPaar(fotos, "anfang", wahl)?.manuell, true);
    assert.equal(fotoPaar(fotos.slice(1), "anfang", wahl), null);
  });
  it("verwirft ungültige Daten und Vergleiche mit demselben Bild", () => {
    const a = bild(1, "front");
    assert.equal(fotoPaar([a, a, { ...bild(2, "front"), date: "?" }], "anfang"), null);
    assert.equal(fotoPaar([a], "anfang", { a: a.photoId, b: a.photoId }), null);
  });
});
