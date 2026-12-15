import {
  add,
  mix,
  lerp,
  polar,
  ik,
  line,
  path,
  box,
  circle,
  tube,
  pad,
  joint,
  grip,
  group,
  person,
  ink,
  white,
  blue,
  gold,
  steel,
  dark,
} from "./zeichen.mjs";

const tau = Math.PI * 2;
const winkel = (a, b) => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 360) / tau;
const tr = ([x, y], grad = 0) => `translate(${x} ${y}) rotate(${grad})`;
const versatz = (t, fern) => (t + (fern ? 0.5 : 0)) % 1;
const wiederhole = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const begrenze = (t, min = 0, max = 1) => Math.max(min, Math.min(max, t));
function weich(t) {
  const x = begrenze(t);
  return x * x * (3 - 2 * x);
}

// Bei den Seitenansichten erzeugen die beiden Gliedmaßen natürliche Tiefenstaffelung.
function bein(hip, foot, fern, laenge) {
  return ik(add(hip, fern ? 2.8 : -2.8, fern ? -1 : 0), foot, laenge, laenge, -1);
}
function arm(shoulder, hand, fern, laenge) {
  return ik(add(shoulder, fern ? 4 : -4, fern ? -1 : 0), hand, laenge + 1, laenge - 1);
}
function fuss(x) {
  return box(x - 13, 217, 26, 8, 3, dark) + line([x - 7, 221], [x + 7, 221], steel, 2);
}
function basis(x, y) {
  return tube([x, 215], [y, 215], 9) + fuss(x) + fuss(y);
}
function anzeige(p, skala = 1) {
  const rahmen =
    box(-15, -33, 30, 34, 4, dark) +
    box(-11, -29, 22, 21, 2, ink, white, 1) +
    path("M-8 -17 H-5 L-3 -21 L0 -13 L3 -24 L6 -17 H8", "none", gold, 1.65) +
    line([-7, -4], [-3, -4], steel, 1.8) +
    line([3, -4], [7, -4], steel, 1.8);
  return group(rahmen, tr(p) + " skewX(-17) scale(" + skala + ")");
}
function rad(p, r, grad) {
  return (
    circle(p, r, dark) +
    circle(p, r - 5, steel, ink, 1.5) +
    wiederhole(6, (i) => {
      const a = grad + 60 * i;
      return line(polar(p, r * 0.34, a - 13), polar(p, r * 0.72, a), dark, r * 0.12);
    }) +
    joint(p, r * 0.25)
  );
}

// Sitzergometer. Der Fußballen steht immer über der Achse des Pedals.
function fahrrad(t) {
  const achse = [160, 176],
    hip = [125, 107],
    shoulder = [151, 51];
  const hand = [208, 83],
    farHand = [217, 80];
  function tritt(fern) {
    const a = versatz(t, fern) * 360;
    const pedal = polar(achse, 22, a);
    const shoe = 3 + 9 * Math.sin((a * tau) / 360);
    const foot = polar(polar(pedal, 10.4, shoe - 90), 7, shoe + 180);
    const brett = group(
      box(-11, 0, 22, 5, 2, dark) + line([-4, 2.5], [4, 2.5], gold, 1.6),
      tr(pedal, shoe),
    );
    return {
      foot,
      shoe,
      knee: bein(hip, foot, fern, 46),
      kurbel: tube(achse, pedal, 6, steel) + brett,
    };
  }
  const v = tritt(false),
    h = tritt(true);
  return (
    basis(101, 240) +
    tube([142, 167], [125, 119], 10, steel) +
    tube([143, 166], [133, 139], 15) +
    circle([124, 142], 4, gold) +
    pad([107, 124], [139, 124], 9) +
    tube([217, 166], [229, 90], 13) +
    path(
      "M96 214 L113 163 Q116 149 129 148 L208 145 L215 127 L231 127 L226 183 Q225 204 243 214 Z",
      white,
    ) +
    path("M110 206 L124 164 Q126 156 136 156 L210 153 L214 206 Z", steel, ink, 1.6) +
    line([184, 164], [201, 163], dark, 3) +
    tube([232, 95], [240, 77], 8, steel) +
    grip([237, 94], [205, 94], 8) +
    grip([205, 94], [211, 76], 7) +
    grip([214, 93], [220, 73], 6) +
    anzeige([241, 79], 1.06) +
    circle(achse, 17, dark) +
    circle(achse, 13, blue, white, 1.4) +
    h.kurbel +
    v.kurbel +
    joint(achse, 6) +
    person({
      hip,
      shoulder,
      head: [162, 28],
      tilt: 5,
      hand,
      farHand,
      elbow: arm(shoulder, hand, false, 36),
      farElbow: arm(shoulder, farHand, true, 36),
      knee: v.knee,
      foot: v.foot,
      shoe: v.shoe,
      farKnee: h.knee,
      farFoot: h.foot,
      farShoe: h.shoe,
      scale: 1.04,
    })
  );
}

// Leichter Lauf. Die Stützphase entspricht genau dem Weg der Bandmarkierungen.
// Die übrige Fußbahn läuft durch Abstoß, Anfersen, Vorschwung und Aufsetzen.
function laufband(t) {
  const hip = [152, 109 + 3.8 * Math.cos(2 * tau * (t - 0.2))];
  const shoulder = add(hip, 9, -58);
  function schritt(fern) {
    const u = versatz(t, fern);
    const punkte = [
      [30.4, 192, -9],
      [15.2, 192, 0],
      [0, 192, 0],
      [-15.2, 191, 8],
      [-30.4, 185, 34],
      [-47, 163, 59],
      [-43, 149, 69],
      [-21, 151, 57],
      [5, 164, 24],
      [25, 179, -3],
    ];
    // Periodische kubische Interpolation der drei Größen.
    const i = Math.floor(u * 10),
      a = u * 10 - i;
    const [dx, y, shoe] = punkte[i].map((p, k) => {
      const q = punkte[(i + 1) % 10][k];
      const v = (q - punkte[(i + 9) % 10][k]) / 2;
      const w = (punkte[(i + 2) % 10][k] - p) / 2;
      return p + a * (v + a * (3 * (q - p) - 2 * v - w + a * (2 * (p - q) + v + w)));
    });
    const foot = [hip[0] + dx, Math.min(y, 192)];
    const grad = 91 + 41 * Math.cos(tau * (u + 0.04));
    const elbow = polar(add(shoulder, fern ? 4 : -4, fern ? -1 : 0), 32, grad);
    return {
      foot,
      shoe,
      knee: bein(hip, foot, fern, 47),
      elbow,
      hand: polar(elbow, 29, grad - 103),
    };
  }
  const v = schritt(false),
    h = schritt(true);
  return (
    fuss(56) +
    fuss(288) +
    tube([261, 202], [239, 109], 11, steel) +
    tube([302, 209], [284, 108], 14) +
    path(
      "M45 202 H244 L261 193 H301 Q316 193 316 206 V219 H45 Q35 219 35 210 Q35 202 45 202 Z",
      white,
    ) +
    box(39, 202, 205, 10, 5, dark) +
    line([49, 215], [238, 215], blue, 2.1) +
    wiederhole(5, (i) => {
      const x = 50 + 38 * i + (1 - ((4 * t) % 1)) * 38;
      return line([x, 205], [x - 3, 209], steel, 2.2);
    }) +
    joint([45, 207], 5) +
    joint([303, 207], 6) +
    wiederhole(4, (i) => line([257 + 7 * i, 210], [261 + 7 * i, 202], dark, 2.2)) +
    grip([212, 107], [288, 107], 10) +
    tube([265, 105], [277, 90], 8) +
    anzeige([277, 91], 1.13) +
    circle([249, 107], 4.5, gold) +
    person({
      hip,
      shoulder,
      head: add(shoulder, 3, -22),
      hand: v.hand,
      elbow: v.elbow,
      foot: v.foot,
      shoe: v.shoe,
      knee: v.knee,
      farHand: h.hand,
      farElbow: h.elbow,
      farFoot: h.foot,
      farShoe: h.shoe,
      farKnee: h.knee,
    })
  );
}

// Hinterrad-Crosstrainer und Arc Trainer haben unterschiedliche Kinematik.
// Am Crosstrainer führt ein Viergelenk die Trittflächen, die Griffe laufen gegenläufig.
function cross(t) {
  const radachse = [69, 175],
    lager = [236, 117];
  const hip = [151, 105 + 1.8 * Math.cos(2 * tau * t)],
    shoulder = add(hip, 9, -55);
  function seite(fern) {
    const d = fern ? 6 : 0;
    const antrieb = polar(add(radachse, d, 0), 26, 360 * versatz(t, fern));
    const oben = add(lager, d, 0);
    const unten = ik(antrieb, oben, 167, 76);
    const wippe = mix(oben, unten, -0.46);
    const hand = add(wippe, -27, -16);
    const stange =
      tube(antrieb, unten, 6, fern ? steel : white) +
      joint(antrieb, 5) +
      tube(unten, oben, 6, fern ? steel : white) +
      joint(unten, 5) +
      tube(oben, wippe, 6, fern ? steel : white) +
      tube(wippe, add(hand, -3, 10), 6, fern ? steel : white) +
      grip(add(hand, -3, 10), add(hand, 3, -10), 6) +
      joint(oben, 6);
    const mitte = mix(antrieb, unten, 0.54);
    const shoe = winkel(antrieb, unten) * 0.5;
    const pedal = add(mitte, 0, -6);
    const foot = polar(polar(pedal, 12, shoe - 90), 5, shoe + 180);
    const brett = group(
      box(-19, -3, 38, 6, 3, dark) + line([-11, 0], [11, 0], steel, 1.4),
      tr(pedal, shoe),
    );
    return {
      hand,
      elbow: arm(shoulder, hand, fern, 34),
      foot,
      knee: bein(hip, foot, fern, 42),
      shoe,
      stange,
      brett,
    };
  }
  const v = seite(false),
    h = seite(true);
  return (
    basis(51, 273) +
    tube([263, 211], [252, 107], 13) +
    tube([252, 120], [267, 77], 10) +
    grip([233, 117], [262, 117], 9) +
    anzeige([267, 79], 1.02) +
    h.stange +
    h.brett +
    path("M28 211 V179 Q28 142 62 140 Q106 134 114 184 L118 211Z", white) +
    rad(radachse, 31, 360 * t) +
    tube(radachse, polar(radachse, 26, 360 * t), 6, steel) +
    joint(radachse, 6) +
    v.stange +
    v.brett +
    person({
      hip,
      shoulder,
      head: add(shoulder, 3, -21),
      scale: 0.96,
      hand: v.hand,
      elbow: v.elbow,
      foot: v.foot,
      shoe: v.shoe,
      knee: v.knee,
      farHand: h.hand,
      farElbow: h.elbow,
      farFoot: h.foot,
      farShoe: h.shoe,
      farKnee: h.knee,
    })
  );
}

// Bogenbahn der hängenden, parallelen Pedalträger. Auf jeder Seite bewegen
// sich Arm und Fuß gemeinsam. Das Schwungrad sitzt vor den Trittflächen.
function bogen(t) {
  const hip = [149, 104 + 1.5 * Math.cos(2 * tau * t)],
    shoulder = add(hip, 11, -54);
  const achse = [266, 155];
  function seite(fern) {
    const d = fern ? 7 : 0,
      phase = versatz(t, fern);
    const lager = [135 + d, 105];
    const vorn = add(lager, 46, 0);
    const kurbel = polar(add(achse, d, 0), 28, 360 * phase);
    const spitze = ik(vorn, kurbel, 84, 90);
    const hinten = add(spitze, -46, 0);
    const vorschub = (spitze[0] - vorn[0]) / 30;
    const foot = add(hinten, 16, -14);
    const griffLager = [223 + d, 105];
    const hand = polar(griffLager, 47, -118 + 20 * vorschub);
    const knick = add(hand, -3, 20);
    const farbe = fern ? steel : white;
    const hebel =
      tube(spitze, kurbel, 6, farbe) +
      joint(kurbel, 4) +
      tube(lager, hinten, 6, farbe) +
      tube(vorn, spitze, 6, farbe) +
      tube(hinten, spitze, 6, farbe) +
      grip(add(hinten, 5, -2), add(spitze, -6, -2), 6) +
      joint(lager, 5) +
      joint(vorn, 5) +
      joint(spitze, 5) +
      tube(griffLager, knick, 6, farbe) +
      grip(knick, add(hand, 2, -10), 6) +
      joint(griffLager, 6);
    return {
      hebel,
      hand,
      foot,
      elbow: arm(shoulder, hand, fern, 33),
      knee: bein(hip, foot, fern, 43),
    };
  }
  const v = seite(false),
    h = seite(true);
  return (
    fuss(76) +
    fuss(302) +
    tube([77, 212], [129, 106], 12) +
    tube([300, 212], [237, 106], 12) +
    tube([113, 105], [266, 105], 12) +
    tube([251, 107], [266, 72], 9) +
    anzeige([266, 74]) +
    tube([110, 106], [116, 87], 6) +
    grip([85, 84], [116, 87], 6) +
    h.hebel +
    path("M227 113 H268 Q304 119 304 162 L308 213 H280 L241 187 Q225 175 227 113Z", white) +
    rad(achse, 31, t * 360) +
    tube(achse, polar(achse, 28, 360 * t), 5, steel) +
    joint(achse, 6) +
    v.hebel +
    person({
      hip,
      shoulder,
      head: add(shoulder, 5, -21),
      scale: 0.96,
      hand: v.hand,
      elbow: v.elbow,
      foot: v.foot,
      knee: v.knee,
      farHand: h.hand,
      farElbow: h.elbow,
      farFoot: h.foot,
      farKnee: h.knee,
    })
  );
}

// Rolltreppe. Ein Umlauf des Sportlers entspricht zwei Stufen. Die Füße
// folgen in der Standphase der bewegten Stufe, in der Luft steigen sie vor.
function treppe(t) {
  const hip = [148, 112 + 2.8 * Math.sin(2 * tau * t)],
    shoulder = add(hip, 9, -53);
  const hand = [209, 94],
    farHand = [217, 91];
  const dx = 36,
    dy = 20;
  const stufe = (u) => [159 - dx * u, 171 + dy * u];
  function fussweg(fern) {
    const u = versatz(t, fern) * 2;
    const phase = begrenze(u - 1);
    const ort = stufe(u - 2 * weich(phase));
    const hub = Math.sin(phase * Math.PI);
    const foot = add(ort, 11 - 6 * hub, -8.5 - 24 * hub);
    return { foot, knee: bein(hip, foot, fern, 40), shoe: 18 * hub };
  }
  const v = fussweg(false),
    h = fussweg(true);
  const stufen = wiederhole(7, (i) => {
    const [x, y] = stufe(((2 * t) % 1) + i - 3);
    const x0 = Math.max(x, 92),
      x1 = Math.min(x + dx, 247);
    if (x1 <= x0) return "";
    const deck = begrenze(y, 126, 208);
    return (
      box(x0, deck, x1 - x0, 213 - deck, 0, steel, "none", 0) +
      line([x0, deck], [x1, deck], ink, 4) +
      line([x0, deck + 4], [x1, deck + 4], white, 2) +
      (x > 92 && y >= 126 && y < 207
        ? line([x, deck], [x, Math.min(209, y + dy)], ink, 2) +
          line([x, deck], [x + 5, deck], gold, 2)
        : "")
    );
  });
  return (
    basis(90, 269) +
    tube([248, 156], [238, 92], 12) +
    tube([237, 95], [251, 68], 8) +
    anzeige([250, 69], 1.05) +
    tube([92, 207], [86, 148], 8) +
    tube([86, 148], [216, 92], 7) +
    grip([205, 95], [247, 91], 10) +
    circle([235, 92], 4, gold) +
    stufen +
    path(
      "M81 213 Q80 207 92 207 H128 L247 141 V126 Q280 117 280 141 V210 Q280 217 273 217 H89Z",
      white,
    ) +
    path("M151 206 L253 149 Q268 141 268 159 V205 Z", steel, ink, 1.6) +
    line([195, 191], [235, 169], dark, 3) +
    joint([254, 161], 6) +
    joint([124, 212], 4) +
    person({
      hip,
      shoulder,
      head: add(shoulder, 4, -20),
      scale: 0.91,
      hand,
      farHand,
      elbow: arm(shoulder, hand, false, 34),
      farElbow: arm(shoulder, farHand, true, 34),
      foot: v.foot,
      knee: v.knee,
      shoe: v.shoe,
      farFoot: h.foot,
      farKnee: h.knee,
      farShoe: h.shoe,
    })
  );
}

// Der Rollwagen fährt mit dem Becken. Am Anfang bleibt der Arm lang.
// Erst gegen Ende der Beinstreckung öffnet sich die Hüfte, dann folgt der Zug.
function rudern(t) {
  const beine = weich(t / 0.62),
    rumpf = weich((t - 0.39) / 0.4),
    zug = weich((t - 0.67) / 0.33);
  const hip = [lerp(165, 108, beine), 160],
    shoulder = polar(hip, 67, -72 - 33 * rumpf);
  const foot = [205, 176],
    farFoot = add(foot, 8, -3);
  const hand = add(shoulder, 63 - 44 * zug, 20 + 7 * zug);
  const farHand = add(hand, 8, -3);
  const rolle = [280, 119],
    radachse = [282, 169];
  const schlitten = group(
    box(-18, 176, 36, 12, 4, dark) +
      joint([-13, 184], 4) +
      joint([13, 184], 4) +
      pad([-16, 177], [16, 177], 10),
    tr([hip[0], 0]),
  );
  const stuetze = (p) => group(box(-11, 9, 34, 7, 3, dark), tr(p, -51));
  return (
    fuss(57) +
    fuss(290) +
    tube([57, 214], [57, 191], 10) +
    tube([41, 193], [272, 193], 11) +
    line([44, 188], [236, 188], steel, 2) +
    schlitten +
    stuetze(farFoot) +
    stuetze(foot) +
    tube([302, 151], [278, 115], 9) +
    tube([300, 137], [257, 76], 7) +
    anzeige([257, 76], 0.85) +
    path(
      "M227 206 L266 122 Q272 108 286 113 Q294 117 301 135 Q337 161 313 201 L306 215 H260Z",
      white,
    ) +
    rad(radachse, 35, t * 144) +
    joint(rolle, 6) +
    line(rolle, farHand, ink, 3) +
    grip(add(hand, -4, 3), add(farHand, 4, -2), 7) +
    person({
      hip,
      shoulder,
      head: add(shoulder, 6, -23),
      tilt: 5 - 8 * rumpf,
      hand,
      farHand,
      elbow: arm(shoulder, hand, false, 35.5),
      farElbow: arm(shoulder, farHand, true, 35.5),
      knee: bein(hip, foot, false, 51.5),
      farKnee: bein(hip, farFoot, true, 54),
      foot,
      farFoot,
      shoe: -51,
      scale: 1.08,
    }) +
    group(box(4, -1, 5, 14, 1, blue, ink, 1.3), tr(foot, -51)) +
    circle(add(hand, -1, 2), 3.2, dark, ink, 1.5)
  );
}

// Kurbelwelle in Höhe des Schultergelenks. Sitz und Fußauflagen bleiben fest.
function armrad(t) {
  const hip = [124, 136],
    shoulder = [121, 69];
  const foot = [168, 205],
    farFoot = [180, 203];
  const welle = [170, 69];
  const hand = polar(welle, 20, t * 360);
  const farHand = polar(add(welle, 8, -2), 20, t * 360 + 180);
  function kurbel(p, fern) {
    return (
      tube(fern ? add(welle, 8, -2) : welle, p, 6, fern ? steel : white) +
      grip(add(p, 0, -9), add(p, 0, 9), 6)
    );
  }
  return (
    basis(79, 269) +
    box(91, 202, 53, 12, 4, dark) +
    tube([117, 200], [117, 154], 16, steel) +
    box(103, 172, 28, 29, 3, white) +
    circle([132, 180], 4, gold) +
    tube([89, 87], [98, 154], 7) +
    tube([97, 155], [135, 155], 8) +
    pad([99, 87], [105, 136], 13) +
    pad([106, 153], [153, 153], 10) +
    grip([156, 214], [198, 214], 5) +
    tube([222, 92], [218, 48], 9) +
    anzeige([218, 47], 0.89) +
    path(
      "M209 214 L202 146 L187 100 Q166 86 166 62 Q178 48 195 53 L241 65 Q259 70 256 94 L244 173 L259 214 Z",
      white,
    ) +
    path("M197 103 L247 82 L237 158 L214 162Z", steel, ink, 1.6) +
    line([214, 109], [231, 102], dark, 3) +
    line([216, 116], [233, 109], dark, 3) +
    joint([227, 186], 8) +
    circle(welle, 15, dark) +
    circle(welle, 11, steel) +
    kurbel(farHand, true) +
    kurbel(hand, false) +
    joint(welle, 6) +
    person({
      hip,
      shoulder,
      head: [123, 44],
      scale: 1.08,
      hand,
      farHand,
      elbow: arm(shoulder, hand, false, 37),
      farElbow: arm(shoulder, farHand, true, 37),
      foot,
      farFoot,
      knee: bein(hip, foot, false, 49),
      farKnee: bein(hip, farFoot, true, 49),
    })
  );
}

function boxstation(t) {
  const haken = [214, 24];
  const nachlauf = (t * 2 + 0.5) % 1;
  const pendel = -7 * Math.sin(Math.PI * nachlauf) * (1 - nachlauf);
  const kette = (a, b) =>
    line(a, b, ink, 4) +
    wiederhole(5, (i) => circle(mix(a, b, 0.1 + 0.2 * i), 1.35, steel, ink, 0.6));
  const sack = group(
    kette([0, 0], [-17, 34]) +
      kette([0, 0], [17, 34]) +
      box(-23, 31, 46, 132, 10, dark) +
      path("M-12 34 Q-20 41 -18 50 V144 Q-16 158 -9 159", "none", steel, 2.4) +
      box(-23, 45, 46, 8, 2, gold) +
      box(-23, 141, 46, 10, 2, steel) +
      box(-19, 30, 6, 11, 2, ink) +
      box(13, 30, 6, 11, 2, ink),
    tr(haken, pendel),
  );
  const nah = 1 - weich(Math.abs(t - 0.25) / 0.22),
    fern = 1 - weich(Math.abs(t - 0.75) / 0.22);
  const schwung = nah + fern;
  const hip = [107 + 4 * schwung, 133 - 2 * schwung];
  const shoulder = add(hip, 8 - 3 * fern, -61);
  const hand = mix([142, 60], [181, 69], nah);
  const farHand = mix([148, 83], [181, 70], fern);
  const foot = [73 + 3 * nah, 215 - 3 * nah],
    farFoot = [151, 216];
  const handschuh = (p, grad, farbe) =>
    group(
      box(-11, -6, 10, 12, 2, gold) +
        path("M-4 -5 Q-2 -10 6 -9 Q13 -9 12 -2 L11 4 Q10 9 2 9 Q-6 10 -6 3 Z", farbe) +
        path("M-5 3 Q1 0 2 5", "none", ink, 1.4) +
        line([2, -6], [6, -6], white, 1.7),
      tr(p, grad),
    );
  return (
    basis(261, 309) +
    tube([305, 213], [305, 37], 11, steel) +
    tube([273, 213], [273, 17], 12) +
    tube([238, 17], [273, 52], 6) +
    tube([307, 32], [273, 32], 8) +
    tube([273, 17], [208, 17], 10) +
    joint([273, 17], 6) +
    joint([273, 52], 5) +
    sack +
    joint(haken, 5) +
    person({
      hip,
      shoulder,
      head: add(shoulder, 4, -22),
      tilt: 5,
      hand,
      farHand,
      elbow: arm(shoulder, hand, false, 33.6),
      farElbow: arm(shoulder, farHand, true, 31.7),
      foot,
      farFoot,
      shoe: 8 + 16 * nah,
      farShoe: 0,
      knee: bein(hip, foot, false, 47),
      farKnee: bein(hip, farFoot, true, 48),
    }) +
    handschuh(farHand, -47 + 47 * fern, dark) +
    handschuh(hand, -64 + 64 * nah, blue)
  );
}

// Sanfte Rückverlagerung am Flexibility Trainer. Der Sitz schwenkt um die
// vordere Achse. Hände, Knie und Füße behalten ihren Kontakt zur Station.
function mobilitaet(t) {
  const knee = [175, 164],
    foot = [139, 202];
  const hip = polar(knee, 55, 220 - 29 * t);
  const shoulder = polar(hip, 66, -81 - 14 * t);
  const hand = [178, 94],
    farHand = [187, 91];
  const sitz = group(
    tube([-66, 23], [-16, 23], 7) + tube([-14, 23], [0, 0], 6) + pad([-70, 16], [-35, 16], 11),
    tr(knee, 40 - 29 * t),
  );
  const tafel = group(
    box(-26, -16, 52, 32, 3, dark) +
      wiederhole(3, (i) => {
        const x = i * 15 - 15,
          punkt = [x + 3 - i * 3, -4];
        return (
          circle(add(punkt, 0, -4), 2, gold, "none", 0) +
          line(punkt, [x, 4], white, 2.5) +
          line([x, 4], [x + 5, 8], white, 2.5) +
          line(add(punkt, 0, 1), [x + 5, -2], white, 1.6)
        );
      }),
    tr([243, 52], 8),
  );
  return (
    fuss(75) +
    fuss(276) +
    path(
      "M73 221 Q190 219 236 133 Q251 101 223 73 L230 65 Q276 101 245 154 Q192 228 73 221Z",
      white,
    ) +
    tube([262, 216], [252, 130], 10) +
    tube([219, 176], [276, 214], 8) +
    tube([224, 81], [243, 56], 8) +
    tafel +
    tube([228, 81], [192, 73], 6) +
    tube([192, 73], [177, 82], 6) +
    grip([177, 82], [178, 104], 7) +
    grip([186, 80], [187, 100], 6) +
    line([225, 85], [216, 131], dark, 3) +
    grip([206, 127], [224, 133], 5) +
    tube([184, 188], [175, 164], 10) +
    tube([153, 207], [137, 210], 6) +
    sitz +
    pad([171, 183], [194, 162], 13) +
    person({
      hip,
      shoulder,
      head: add(shoulder, 3, -24),
      tilt: 5 - 6 * t,
      scale: 1.06,
      hand,
      farHand,
      elbow: arm(shoulder, hand, false, 36),
      farElbow: arm(shoulder, farHand, true, 36),
      knee,
      foot,
      shoe: 18,
    }) +
    joint([175, 181], 6) +
    circle([137, 210], 6, dark)
  );
}

export const szenen = {
  block_bike: fahrrad,
  block_c_lauf: laufband,
  block_c_cross: cross,
  block_c_arc: bogen,
  block_c_treppe: treppe,
  block_c_rudern: rudern,
  block_c_armrad: armrad,
  block_c_boxen: boxstation,
  block_c_mobilitaet: mobilitaet,
};

export const kreise = [
  "block_bike",
  "block_c_lauf",
  "block_c_cross",
  "block_c_arc",
  "block_c_treppe",
  "block_c_armrad",
  "block_c_boxen",
];
