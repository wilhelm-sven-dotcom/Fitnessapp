/**
 * Aus parametrischen Szenen entstehen die lokalen WebP-Bildfolgen der App.
 * Aufruf im Projektstamm mit node scripts/figuren/erzeugen.mjs.
 * Die Eingabe sind nur die hier gezeichneten Vektoren. Produktfotos bleiben unberührt.
 */
import sharp from "sharp";
import { writeFile } from "node:fs/promises";
import { szene } from "./zeichen.mjs";

const dateien = ["ausdauer", "baenke", "beine", "frei", "oberkoerper", "rumpf"];
const bewegungen = new Map();
const kreise = new Set();
for (const datei of dateien) {
  const gruppe = await import("./" + datei + ".mjs");
  for (const [id, f] of Object.entries(gruppe.szenen)) {
    if (bewegungen.has(id) || !/^[a-z0-9_]+$/.test(id)) throw new Error(id);
    bewegungen.set(id, f);
  }
  for (const id of gruppe.kreise ?? []) {
    if (!gruppe.szenen[id]) throw new Error(id);
    kreise.add(id);
  }
}

async function zeichne(id, zeichnen) {
  const rund = kreise.has(id),
    anzahl = rund ? 16 : 13;
  const bilder = [];
  const svg = new Set();
  for (let i = 0; i < anzahl; i++) {
    const t = i / (rund ? anzahl : anzahl - 1);
    const inhalt = zeichnen(t);
    if (!inhalt || /undefined|NaN|Infinity/.test(inhalt)) throw new Error(id + " bei " + t);
    svg.add(inhalt);
    bilder.push(Buffer.from(szene(inhalt)));
  }
  if (svg.size < 4) throw new Error("Unbeweglich: " + id);
  // 16 × 504 bleibt innerhalb von 8192 Pixeln, auch beim größten Bild.
  const basis = "public/bewegung/" + id;
  for (const breite of [504, 252]) {
    const hoehe = (2 * breite) / 3,
      layer = [];
    for (const [i, input] of bilder.entries()) {
      const png = await sharp(input, { density: 216 }).resize(breite, hoehe).png().toBuffer();
      layer.push({ left: i * breite, top: 0, input: png });
    }
    await sharp({
      create: { width: breite * anzahl, height: hoehe, channels: 3, background: "#eceff5" },
    })
      .composite(layer)
      .webp({ quality: 84, effort: 4 })
      .toFile(basis + (breite === 504 ? "" : "-klein") + ".webp");
  }
  await sharp(bilder[rund ? 6 : 8], { density: 144 })
    .resize(132, 132)
    .webp({ quality: 86 })
    .toFile(basis + "-mini.webp");
}
const auswahl = process.argv.slice(2);
for (const [id, zeichnen] of bewegungen) {
  if (auswahl.length && !auswahl.includes(id)) continue;
  await zeichne(id, zeichnen);
  console.log(id);
}
const liste = (werte) =>
  [...werte]
    .sort()
    .map((id) => '  "' + id + '",')
    .join("\n");
await writeFile(
  "lib/bewegungsphasen.ts",
  [
    "// Generiert aus scripts/figuren/erzeugen.mjs. Für neue Szenen dort ergänzen.",
    "export const FEINE_BEWEGUNGEN: ReadonlySet<string> = new Set([",
    liste(bewegungen.keys()),
    "]);",
    "export const FEINE_KREISE: readonly string[] = [",
    liste(kreise),
    "];",
    "",
  ].join("\n"),
);
