import assert from "node:assert/strict";
import test from "node:test";
import { LIB, STUDIO_EQUIP } from "@/lib/exercises";
import { katalogNr, LIFE_FITNESS } from "@/lib/life-fitness";
import { auswahlTreffer, passtZurSuche, tauschAlternativen, typVon } from "@/lib/uebungsauswahl";
import { ex } from "./helfer";

const brust = ex("chest_press_machine");
const axen = ex("dual_axis_press");
const fly = ex("pec_deck");
const ort = {
  pool: [brust, axen, fly, ex("curl_machine"), ex("shoulder_press_machine")],
  katalog: LIB.map(ex => ({ ex })),
  equip: STUDIO_EQUIP,
  aktuell: brust.id,
  alle: false,
  suche: "",
};
const alle = { ...ort, alle: true };

test("ATLAS erkennt denselben Hauptmuskel, priorisiert Varianten und trennt Bizeps von Trizeps", () => {
  const treffer = auswahlTreffer(ort);
  assert.deepEqual(tauschAlternativen(treffer, brust).map(t => t.ex.id), [axen.id, fly.id]);
  assert.deepEqual(tauschAlternativen(treffer, ex("extension_machine")), []);
  assert.deepEqual(tauschAlternativen(treffer), []);
  assert.ok(treffer.every(t => t.lokal && t.ex.id !== brust.id));
});

test("ATLAS überspringt fremde, gesperrte und belegte Geräte, auch bei gleichem Hauptmuskel", () => {
  const treffer = auswahlTreffer({
    ...alle,
    katalog: [
      { ex: brust }, { ex: axen, gesperrt: "Schon im Plan" }, { ex: fly },
      { ex: ex("bench_bar") }, { ex: ex("pushup") },
    ],
  });
  assert.equal(treffer.find(t => t.ex.id === axen.id)?.gesperrt, "Schon im Plan");
  assert.deepEqual(tauschAlternativen(treffer, brust).map(t => t.ex.id), [fly.id]);
  assert.deepEqual(tauschAlternativen(treffer, brust, treffer.find(t => t.ex.id === fly.id && t.lokal)!.modell!.key), []);
});

test("Ausdauer und Kraft bleiben als Tipp getrennt, in Alle ist beides auffindbar", () => {
  const beine = ex("leg_press");
  const rad = ex("block_bike");
  const pool = [beine, rad];
  const treffer = auswahlTreffer({ ...alle, pool, aktuell: "", katalog: pool.map(ex => ({ ex })) });
  assert.deepEqual(tauschAlternativen(treffer, rad), []);
  assert.deepEqual(tauschAlternativen(treffer, beine), []);
  assert.deepEqual(new Set(treffer.map(t => t.typ)), new Set(["ausdauer", "maschine"]));
});

test("Alle enthält jede Übung und jedes konkrete Modell mit eindeutiger Zuordnung", () => {
  const treffer = auswahlTreffer(alle);
  assert.deepEqual(new Set(treffer.map(t => t.ex.id)), new Set(LIB.map(e => e.id)));
  assert.deepEqual(new Set(treffer.flatMap(t => t.modell ? [t.modell.key] : [])), new Set(LIFE_FITNESS.map(m => m.key)));
  assert.equal(new Set(treffer.map(t => [t.ex.id, t.modell?.key].join("/"))).size, treffer.length);
  const pressen = treffer.filter(t => t.ex.id === brust.id);
  assert.equal(pressen.filter(t => t.aktuell).length, 1);
  assert.equal(pressen.find(t => t.aktuell)?.modell?.key, "lf:ss-cp");
  assert.equal(pressen.find(t => t.modell?.key === "lf:op-cp")?.lokal, false);
  const wechsel = auswahlTreffer({ ...alle, aktuellesModell: "lf:op-cp" });
  assert.equal(wechsel.find(t => t.aktuell)?.modell?.key, "lf:op-cp");
  assert.equal(wechsel.find(t => t.modell?.key === "lf:ss-cp")?.lokal, true);
});

test("Suche verbindet Namen, Muskel, Modellcode und auch dreistellige LF1-Nummern", () => {
  for (const suche of ["LF1: 011", "LF011", "Brust 11", "011 SS-CP Trizeps", "insignia chest press 011"]) {
    const treffer = auswahlTreffer({ ...alle, suche });
    assert.equal(treffer.length, 1, suche);
    assert.equal(treffer[0].modell?.key, "lf:ss-cp");
  }
  assert.ok(passtZurSuche(ex("row_machine"), undefined, "ruecken"));
  assert.ok(passtZurSuche(ex("leg_press"), undefined, "gesaess"));
  assert.ok(!passtZurSuche(brust, undefined, "011"));
  assert.equal(auswahlTreffer({ ...ort, suche: "LF1: 034" }).length, 0);
  assert.ok(auswahlTreffer({ ...alle, suche: "LF1: 034" }).some(t => !t.lokal && t.ex.id === brust.id));
  const zug = auswahlTreffer({ ...alle, suche: "Pulley 2:1" });
  assert.ok(zug.length && zug.every(t => t.modell?.label.includes("2:1")));
});

test("Geräte am aktuellen Ort bleiben von anderen Orten und deren Freigaben getrennt", () => {
  const pool = [ex("bench_db")];
  const katalog = pool.map(ex => ({ ex }));
  const zuhause = auswahlTreffer({ ...alle, pool, katalog, aktuell: "", equip: ["db", "bench"] });
  assert.ok(zuhause.some(t => !t.modell && t.lokal));
  assert.ok(zuhause.every(t => !t.modell || !t.lokal));
  const studio = auswahlTreffer({ ...alle, pool, katalog, aktuell: "", equip: ["db", ...STUDIO_EQUIP] });
  assert.ok(studio.every(t => t.modell));
  assert.equal(studio.filter(t => t.lokal).length, 1);
});

test("Suche im Studio findet auch das zweite Modell einer Übung", () => {
  const pool = [ex("cable_curl")];
  const standard = auswahlTreffer({ ...ort, pool });
  assert.equal(standard.length, 1);
  assert.equal(katalogNr(standard[0].modell!), "066");
  const treffer = auswahlTreffer({ ...ort, pool, suche: "067" });
  assert.equal(treffer.length, 1);
  assert.equal(katalogNr(treffer[0].modell!), "067");
  assert.equal(treffer[0].lokal, true);
  const aktuell = pool[0].id;
  const unbestimmt = auswahlTreffer({ ...ort, pool, aktuell, suche: "066" });
  assert.equal(unbestimmt.length, 1);
  assert.equal(unbestimmt[0].aktuell, false);
  const wechsel = auswahlTreffer({ ...ort, pool, aktuell, aktuellesModell: standard[0].modell!.key });
  assert.equal(katalogNr(wechsel[0].modell!), "067");
});

test("Typ und Muskel kombinieren, Nebenmuskeln als solche erkennen und eigene Übungen finden", () => {
  const treffer = auswahlTreffer({ ...alle, typ: "maschine", muskel: "triceps" });
  assert.ok(treffer.every(t => t.typ === "maschine" && (t.muskel === "triceps" || t.neben === "triceps")));
  assert.ok(treffer.some(t => t.ex.id === brust.id && t.neben === "triceps"));
  assert.ok(treffer.some(t => t.ex.id === "extension_machine" && t.muskel === "triceps"));
  assert.equal(typVon(ex("bench_db")), "hantel");
  assert.equal(typVon(ex("pushup")), "koerper");
  assert.equal(typVon(ex("cable_curl")), "kabel");
  const selbst = ex("pushup", { id: "eigene", name: "Meins", custom: true });
  assert.equal(auswahlTreffer({ ...alle, katalog: [{ ex: selbst }], suche: "eigene meins" })[0].ex.id, selbst.id);
});

test("für den unteren Rücken keine Zugübungen als gleichwertigen Tausch vorschlagen", () => {
  const aktuell = ex("seated_back_extension");
  const pool = [ex("back_ext"), ex("row_machine"), ex("lat_pulldown")];
  const treffer = auswahlTreffer({ ...ort, pool, aktuell: aktuell.id });
  assert.deepEqual(tauschAlternativen(treffer, aktuell).map(t => t.ex.id), ["back_ext"]);
});
