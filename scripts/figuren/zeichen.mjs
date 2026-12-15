/**
 * Originalzeichnungen für spotter. Alle Maße in der Zeichenfläche 360 × 240,
 * Gelenke und mechanische Drehpunkte in lokalen Koordinaten.
 */
export const ink = "#14151a",
  white = "#ffffff",
  blue = "#304bff",
  gold = "#ffd236",
  steel = "#b3bbc9",
  dark = "#4a5368",
  orange = "#ff641e";
const haut = "#ffcc94",
  schatten = "#e7a974",
  hose = "#30333b";
const rad = Math.PI / 180;
const d = (n) => Number(n.toFixed(2));
const xy = (p) => p.map(d).join(" ");
export const add = ([x, y], dx, dy) => [x + dx, y + dy];
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
export const polar = (p, l, a) => add(p, l * Math.cos(a * rad), l * Math.sin(a * rad));
/** Zweigliedrige Kette zwischen festen Kontaktpunkten. */
export function ik([x, y], [u, v], a, b, seite = 1) {
  const dist = Math.hypot(u - x, v - y) || 0.0001;
  const laenge = Math.max(Math.abs(a - b), Math.min(a + b, dist)) || dist;
  const i = (laenge * laenge + a * a - b * b) / (2 * laenge);
  const j = seite * Math.sqrt(Math.max(0, a * a - i * i));
  return [x + ((u - x) * i - (v - y) * j) / dist, y + ((v - y) * i + (u - x) * j) / dist];
}
export const group = (s, tr) => '<g transform="' + tr + '">' + s + "</g>";
export const path = (form, fill = "none", stroke = ink, width = 2) =>
  '<path d="' +
  form +
  '" fill="' +
  fill +
  '" stroke="' +
  stroke +
  '" stroke-width="' +
  width +
  '"/>';
export const line = (a, b, farbe = ink, dicke = 2) =>
  path("M" + xy(a) + "L" + xy(b), "none", farbe, dicke);
export const box = (x, y, w, h, r = 3, fill = white, stroke = ink, width = 2) =>
  '<rect x="' +
  d(x) +
  '" y="' +
  d(y) +
  '" width="' +
  d(w) +
  '" height="' +
  d(h) +
  '" rx="' +
  r +
  '" fill="' +
  fill +
  '" stroke="' +
  stroke +
  '" stroke-width="' +
  width +
  '"/>';
export const circle = ([x, y], r, fill = white, stroke = ink, width = 2) =>
  '<circle cx="' +
  d(x) +
  '" cy="' +
  d(y) +
  '" r="' +
  r +
  '" fill="' +
  fill +
  '" stroke="' +
  stroke +
  '" stroke-width="' +
  width +
  '"/>';
export const tube = (a, b, w = 9, fill = white) => line(a, b, ink, w + 3.6) + line(a, b, fill, w);
export const pad = (a, b, w = 13) => tube(a, b, w, blue);
export const joint = (p, r = 6) => circle(p, r) + circle(p, r * 0.34, steel, ink, 1.3);
export const plate = (p, r = 16) =>
  circle(p, r, gold) + circle(p, r * 0.72, "none", ink, 1.1) + joint(p, r * 0.26);
export const grip = (a, b, w = 6) => tube(a, b, w, dark);
export const db = (p, r = 9) =>
  circle(p, r, gold) + circle(p, r * 0.55, dark) + circle(p, r * 0.21, white, ink, 1);
export function stack(x, bottom, width, height, t) {
  const y = bottom - height,
    m = x + width / 2,
    lift = height * 0.19 * t;
  const platte = (yy, h, farbe) => box(x + 3, yy, width - 6, h, 1.5, farbe, ink, 1.5);
  const ss = Math.max(4, height * 0.044);
  let s =
    box(x, y, width, height, Math.min(width * 0.3, 13), white) +
    box(x + 6, y + 7, width - 12, height - 10, 6, "#e7ebf3", ink, 1.4) +
    line([x + width * 0.29, y + 9], [x + width * 0.29, bottom - 5], ink, 2) +
    line([x + width * 0.71, y + 9], [x + width * 0.71, bottom - 5], ink, 2) +
    line([m, y + 9], [m, bottom - ss * 6 - lift], ink, 2) +
    joint([m, y + 11], Math.min(width * 0.2, 7));
  for (let i = 1; i <= 8; i++)
    s += platte(bottom - 4 - ss * i - (i > 3 ? lift : 0), ss, i > 3 ? gold : steel);
  return (
    s +
    circle([m, bottom - 4 - ss * 4.5 - lift], 2.2, white, ink, 1.2) +
    tube([x - 1, bottom - 3], [x + width + 1, bottom - 3], 6)
  );
}
const transform = (p, deg, scale = 1, face = 1) =>
  "translate(" + xy(p) + ") rotate(" + d(deg) + ") scale(" + scale * face + " " + scale + ")";

function kopf(p, face, tilt, scale) {
  const profil =
    path(
      "M-9 -6 Q-5 -14 5 -10 Q10 -9 10 -3 L13 1 Q14 3 10 3 L10 7 Q10 12 4 12 L0 11 Q-10 7 -9 -6Z",
      haut,
      ink,
      1.65,
    ) +
    path(
      "M-10 3 Q-15 -12 -6 -13 Q-10 -16 -2 -15 C4 -14 10 -17 11 -10 Q12 -6 6 -7 Q-3 -10 -3 -3 L-4 1 L-7 0 L-8 5Z",
      hose,
      ink,
      1.7,
    ) +
    path("M-6 4 Q-10 -1 -7 -2 Q-5 -3 -4 0", haut, ink, 1.35) +
    circle([6, -1], 1.15, ink, "none", 0) +
    line([4, -4], [7, -4.5], ink, 1.4) +
    path("M6 6 Q7 7 9 6", "none", ink, 1.15);
  const vorne =
    path(
      "M-10 -7 L10 -7 L10 1 Q13 -2 12 3 Q12 6 9 6 Q0 19 -9 6 Q-12 6 -12 3 Q-13 -2 -10 1 Z",
      haut,
      ink,
      1.65,
    ) +
    path(
      "M-10 1 C-15 -6 -12 -14 -6 -13 L-9 -15 C4 -13 10 -19 12 -9 L10 1 L7 -6 Q-4 -5 -7 -9Z",
      hose,
      ink,
      1.7,
    ) +
    circle([-4, -0.5], 1, ink, "none", 0) +
    circle([4, -0.5], 1, ink, "none", 0) +
    line([-6, -3.5], [-3, -3], ink, 1.3) +
    line([6, -3.5], [3, -3], ink, 1.3) +
    path("M0 1 L-1 3 H1 M-3 6 Q0 8 3 6", "none", ink, 1.1);
  return group(face === 0 ? vorne : profil, transform(p, tilt, scale, face || 1));
}
function schuh(p, face, rotation, k) {
  return group(
    path("M-6 -4 Q-4 -2 2 -4 L10 1 Q19 2 17 7 Q16 10 -5 9 Q-9 8 -6 -4Z", white, ink, 1.9) +
      path("M-6 5 Q6 7 16 5 M4 -1 L2 2 M7 0 L5 3", "none", ink, 1.15),
    transform(p, rotation, k, face),
  );
}
function kontur(a, b, ra, rb) {
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]) / rad;
  const A = polar(a, ra, angle - 90),
    B = polar(b, rb, angle - 90),
    C = polar(b, rb, angle + 90),
    D = polar(a, ra, angle + 90);
  return (
    "M" +
    xy(A) +
    " L" +
    xy(B) +
    " A" +
    rb +
    " " +
    rb +
    " 0 0 1 " +
    xy(C) +
    " L" +
    xy(D) +
    " A" +
    ra +
    " " +
    ra +
    " 0 0 1 " +
    xy(A) +
    " Z"
  );
}
function glied(a, b, c, r1, r2, r3, farbe, k) {
  // Überlappende Segmente ohne Trennlinie am gebeugten Gelenk.
  const ab = kontur(a, b, r1 * k, r2 * k),
    bc = kontur(b, c, r2 * k, r3 * k);
  return (
    path(ab, farbe, ink, 3.5 * k) +
    path(bc, farbe, ink, 3.5 * k) +
    path(ab, farbe, "none") +
    path(bc, farbe, "none")
  );
}
function arm(a, b, c, k, fern) {
  const farbe = fern ? schatten : haut;
  return (
    glied(a, b, c, 6.7, 5.25, 4.2, farbe, k) +
    path(kontur(a, mix(a, b, 0.3), 8.4 * k, 7.2 * k), fern ? "#e64e14" : orange, ink, 1.6 * k) +
    circle(c, 5.6 * k, farbe, ink, 1.6 * k) +
    line(add(c, 1 * k, 2.4 * k), add(c, 3 * k, 0.5 * k), "#9c5529", 1.3 * k)
  );
}
function bein(a, b, c, k, fern, f, rot) {
  return (
    glied(a, b, c, 10.6, 7.1, 4.6, fern ? schatten : haut, k) +
    path(kontur(a, mix(a, b, 0.52), 12.1 * k, 10.2 * k), fern ? "#252732" : hose, ink, 1.6 * k) +
    line(mix(b, c, 0.8), c, white, 8.5 * k) +
    schuh(c, f, rot, k)
  );
}

export function person({
  hip: h,
  shoulder: s,
  elbow: e,
  hand: g,
  knee: n,
  foot: f,
  face = 1,
  spread = face === 0 ? 18 : 4,
  scale: k = 1,
  farElbow: fe = add(e, 9 * (face || 1), -2),
  farHand: fg = add(g, 9 * (face || 1), -2),
  farKnee: fn = add(n, 9 * (face || 1), -2),
  farFoot: ff = add(f, 9 * (face || 1), -2),
  armOffsetY = 0,
  shoe = 0,
  farShoe = shoe,
  tilt = 0,
  head,
  frontArms = face === 0,
  vorArm = "",
}) {
  const dir = face || 1;
  const hBreite = face === 0 ? 8 : spread * 0.7;
  const winkel = Math.atan2(s[1] - h[1], s[0] - h[0]) / rad;
  const kopfMitte = head ?? polar(s, 22 * k, winkel);
  const schulterbreite = Math.max(14 * k, spread + 2 * k);
  const rumpf = path(kontur(h, s, 12 * k, schulterbreite), orange, ink, 1.9 * k);
  const armFern = arm(add(s, dir * spread, -1 + armOffsetY), fe, fg, k, face !== 0);
  const beinFern = bein(add(h, dir * hBreite, -1), fn, ff, k, face !== 0, dir, farShoe);
  return (
    (frontArms ? "" : armFern) +
    (face === 0 ? "" : beinFern) +
    rumpf +
    (face === 0 ? beinFern + line(add(h, -hBreite, -1), add(h, hBreite, -1), hose, 14 * k) : "") +
    bein(add(h, -dir * hBreite, 0), n, f, k, false, face === 0 ? -1 : dir, shoe) +
    tube(polar(s, k * 9, winkel), kopfMitte, k * 10, haut) +
    kopf(kopfMitte, face, tilt, k) +
    (frontArms ? armFern : "") +
    vorArm +
    arm(add(s, -dir * spread, armOffsetY), e, g, k, false)
  );
}

export function szene(inhalt) {
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="240" viewBox="0 0 360 240" stroke-linecap="round" stroke-linejoin="round">' +
    '<rect width="360" height="240" fill="#eceff5"/>' +
    line([16, 227], [344, 227], ink, 1.5) +
    inhalt +
    "</svg>"
  );
}
