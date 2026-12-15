import type { BodyMetric } from "@/lib/types";
import { TAG_MS } from "@/lib/zeit";

export const ANSICHTEN = [
  { value: "front", label: "Vorne" },
  { value: "left", label: "Links" },
  { value: "right", label: "Rechts" },
  { value: "back", label: "Hinten" },
] as const;
export type FotoAnsicht = NonNullable<BodyMetric["photoView"]>;
export type Foto = BodyMetric & { photoId: string };
export type Zeitraum = "anfang" | "vier" | "vorher";

export function ansicht(m: BodyMetric) {
  return ANSICHTEN.find((a) => a.value === m.photoView);
}

/** Abstand der örtlichen Kalendertage, auch bei einer Zeitumstellung. */
export function fototage(a: BodyMetric, b: BodyMetric) {
  const tag = (iso: string) => {
    const d = new Date(iso);
    return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / TAG_MS;
  };
  return tag(b.date) - tag(a.date);
}

/** Findet das letzte Paar gleicher Perspektive, bevorzugt zwei verschiedene
 * Kalendertage. Kein automatischer Vergleich von vorne und hinten. */
export function fotoPaar(fotos: Foto[], zeitraum: Zeitraum, auswahl?: { a: string; b: string }) {
  const geordnet = fotos
    .filter((m) => Number.isFinite(Date.parse(m.date)))
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  if (auswahl) {
    const a = geordnet.find((f) => f.photoId === auswahl.a),
      b = geordnet.find((f) => f.photoId === auswahl.b);
    if (a && b && a.photoId !== b.photoId && Date.parse(a.date) <= Date.parse(b.date))
      return { a, b, manuell: true };
  }
  const gruppen = new Map<string, Foto[]>();
  for (const f of geordnet) {
    const key = ansicht(f)?.value ?? "unbekannt";
    if (!gruppen.has(key)) gruppen.set(key, []);
    gruppen.get(key)!.push(f);
  }
  const paare = [...gruppen.values()].flatMap((gruppe) => {
    const b = gruppe[gruppe.length - 1];
    const andere = gruppe.filter((f) => f.photoId !== b.photoId);
    if (!andere.length) return [];
    const tage = andere.filter((f) => fototage(f, b) > 0);
    const pool = tage.length ? tage : andere;
    const a =
      zeitraum === "anfang"
        ? pool[0]
        : zeitraum === "vorher"
          ? pool[pool.length - 1]
          : pool.reduce((best, f) =>
              Math.abs(fototage(f, b) - 28) <= Math.abs(fototage(best, b) - 28) ? f : best,
            );
    return [{ a, b, manuell: false }];
  });
  return (
    paare.sort(
      (x, y) =>
        Number(!!ansicht(y.a)) - Number(!!ansicht(x.a)) ||
        Number(fototage(y.a, y.b) > 0) - Number(fototage(x.a, x.b) > 0) ||
        Date.parse(y.b.date) - Date.parse(x.b.date),
    )[0] ?? null
  );
}

export function fotoZeitraum(a: Foto, b: Foto) {
  const tage = fototage(a, b);
  if (!tage) return "Am selben Tag";
  if (tage % 7 === 0) return tage === 7 ? "1 Woche" : tage / 7 + " Wochen";
  return tage === 1 ? "1 Tag" : tage + " Tage";
}
