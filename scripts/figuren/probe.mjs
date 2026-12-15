// Vorschau beim Zeichnen: node scripts/figuren/probe.mjs beine
import sharp from "sharp";
import { szene } from "./zeichen.mjs";
const name = process.argv[2];
if (!/^[a-z]+$/.test(name)) throw new Error("Name fehlt");
const { szenen, kreise = [] } = await import("./" + name + ".mjs");
const bilder = [];
for (const [i, [id, zeichnen]] of Object.entries(szenen).entries()) {
  console.log(i + 1, id);
  const phasen = kreise.includes(id) ? [0, 0.33, 0.66] : [0, 0.5, 1];
  for (const [j, t] of phasen.entries()) {
    const svg = szene(zeichnen(t));
    if (/NaN|undefined|Infinity/.test(svg)) throw new Error(id + " bei " + t);
    bilder.push({ input: Buffer.from(svg), left: 361 * j, top: 241 * i });
  }
}
await sharp({
  create: {
    width: 1082,
    height: 241 * Object.keys(szenen).length,
    channels: 3,
    background: "#ffffff",
  },
})
  .composite(bilder)
  .png()
  .toFile("/tmp/" + name + ".png");
