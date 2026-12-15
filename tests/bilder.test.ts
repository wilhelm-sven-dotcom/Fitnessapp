/**
 * Mitgelieferte Bilder (public/geraete, public/bewegung, public/momente):
 * jede eingetragene Kennung hat ihre Dateien, und jede Datei gehört zu einer
 * Übung, einer Aufwärmübung oder einem Gerät der App. Sonst zeigte die App
 * ein leeres Feld, oder ein Bild läge ungenutzt im Offline-Speicher.
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { describe, test } from "node:test";
import sharp from "sharp";
import {
  BEWEGUNGEN,
  GLEICHE_BEWEGUNGEN,
  KREISE,
  MUSTER_BILD,
  bewegungMiniUrl,
  bewegungUrl,
  bildanzahl,
  phasenPosition,
  hatBewegung,
  imKreis,
} from "@/lib/bewegung";
import { LIB, MASCHINEN_KEYS } from "@/lib/exercises";
import { FEINE_BEWEGUNGEN } from "@/lib/bewegungsphasen";
import { LIFE_FITNESS, modellBild, modelleFuer } from "@/lib/life-fitness";
import { geraetBildUrl } from "@/lib/geraete";
import { momentUrl, type Moment } from "@/lib/momente";
import { WARMUP_CATALOG } from "@/lib/warmup";

/** `/ordner/datei.webp?v=1` → Pfad in `public/`. */
const datei = (url: string) => `public${url.split("?")[0]}`;

describe("Bewegungsbilder", () => {
  const uebungen = new Set(LIB.map((e) => e.id));
  const drills = new Set(WARMUP_CATALOG.map((d) => d.id));

  test("alle Übungen und alle Life-Fitness-Modelle haben einen Bewegungsablauf", () => {
    for (const id of uebungen) assert.ok(hatBewegung(id), id);
    for (const m of LIFE_FITNESS) {
      assert.ok(existsSync(datei(modellBild(m))), m.key);
      const passend = LIB.filter(e => modelleFuer(e, [m.key]).length);
      assert.ok(passend.length && passend.every(e => hatBewegung(e.id)), m.label);
    }
  });

  test("die Haltepunkte treffen ganze Bilder der neuen Kraft- und Ausdauerabläufe", async () => {
    for (const id of FEINE_BEWEGUNGEN) {
      const n = bildanzahl(id);
      assert.equal(n, imKreis(id) ? 16 : 13, id);
      for (const klein of [false, true]) {
        const { width, height } = await sharp(datei(bewegungUrl(id, klein)!)).metadata();
        assert.equal(width, height * 1.5 * n, id);
        assert.ok(width <= 8192);
      }
      for (let i=0; i<4; i++) {
        assert.equal((n-1)*phasenPosition(id, i), i*4, id);
      }
    }
  });

  test("jede eingetragene Bewegung hat beide Dateien", () => {
    assert.ok(BEWEGUNGEN.length >= 50, `${BEWEGUNGEN.length} Bewegungen`);
    for (const id of BEWEGUNGEN) {
      for (const klein of [false, true]) {
        const url = bewegungUrl(id, klein);
        assert.ok(url && existsSync(datei(url)), `${id}${klein ? " (klein)" : ""}: Datei fehlt`);
      }
    }
  });

  test("jede Bewegung hat ihr Vorschaubild für Listen, jedes Muster ein Bild", () => {
    for (const id of BEWEGUNGEN) {
      const url = bewegungMiniUrl(id);
      assert.ok(url && existsSync(datei(url)), `${id}: Vorschaubild fehlt`);
    }
    for (const [muster, id] of Object.entries(MUSTER_BILD))
      assert.ok(hatBewegung(id), `Muster ${muster}: ${id} hat kein Bild`);
    assert.equal(bewegungMiniUrl("birddog"), bewegungMiniUrl("bird_dog"));
    assert.equal(bewegungMiniUrl("gibt_es_nicht"), null);
  });

  test("jede Bewegung gehört zu einer Übung oder Aufwärmübung der App", () => {
    for (const id of BEWEGUNGEN) assert.ok(uebungen.has(id) || drills.has(id), `${id} gibt es nicht`);
  });

  test("keine Datei ohne Eintrag", () => {
    const ids = readdirSync("public/bewegung")
      .filter((f) => f.endsWith(".webp"))
      .map((f) => f.replace(/(-klein|-mini)?\.webp$/, ""));
    for (const id of ids) assert.ok(hatBewegung(id), `public/bewegung/${id}: nicht eingetragen`);
  });

  test("Kreisbewegungen haben ein Bild, alles andere läuft hin und zurück", () => {
    assert.ok(KREISE.length > 0);
    for (const id of KREISE) assert.ok(hatBewegung(id), `${id}: im Kreis, aber ohne Bild`);
    assert.equal(imKreis("bike_easy"), true);
    assert.equal(imKreis("goblet"), false);
    assert.equal(imKreis("gibt_es_nicht"), false);
  });

  test("gleiche Bewegung: Katalog-Übung nutzt das Bild der Aufwärmübung", () => {
    for (const [uebung, bild] of Object.entries(GLEICHE_BEWEGUNGEN)) {
      assert.ok(uebungen.has(uebung), `${uebung} gibt es im Katalog nicht`);
      assert.ok(BEWEGUNGEN.includes(bild), `${bild} hat kein Bild`);
      assert.equal(bewegungUrl(uebung), bewegungUrl(bild));
      assert.equal(bewegungUrl(uebung, true), bewegungUrl(bild, true));
    }
  });

  test("ohne Bild gibt es keine Adresse", () => {
    assert.equal(bewegungUrl("gibt_es_nicht"), null);
    assert.equal(bewegungUrl(undefined), null);
    assert.equal(hatBewegung(""), false);
  });
});

describe("Gerätebilder", () => {
  test("alle elf Studiogeräte haben beide Dateien", () => {
    for (const key of [...MASCHINEN_KEYS, "cable"] as const) {
      for (const klein of [false, true]) {
        const url = geraetBildUrl(key as Parameters<typeof geraetBildUrl>[0], klein);
        assert.ok(url && existsSync(datei(url)), `${key}${klein ? " (klein)" : ""}: Bild fehlt`);
      }
    }
  });
});

describe("Momente", () => {
  const ALLE: Moment[] = [
    "begruessung",
    "ort-zuhause",
    "ort-studio",
    "rekord",
    "gespeichert",
    "verlauf-leer",
    "uebersicht-leer",
    "koerper-leer",
    "nichts-gefunden",
    "atlas-aus",
  ];
  test("jeder Moment hat seine Datei, Querformate auch die kleine", () => {
    for (const m of ALLE) {
      assert.ok(existsSync(datei(momentUrl(m))), `${m}: Datei fehlt`);
      assert.ok(existsSync(datei(momentUrl(m, true))), `${m} (klein): Datei fehlt`);
    }
  });
});
