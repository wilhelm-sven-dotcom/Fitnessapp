import {
  add,
  lerp,
  polar,
  ik,
  mix,
  line,
  box,
  circle,
  tube,
  pad,
  joint,
  plate,
  grip,
  stack,
  group,
  person,
  ink,
  white,
  blue,
  gold,
  steel,
  dark,
} from "./zeichen.mjs";

// Schwarze Füße, höhenverstellbare Sitzstütze und Rollen der Steckgewichtsgeräte.
const fuss = (x) => box(x - 13, 217, 26, 8, 3, dark) + line([x - 6, 221], [x + 6, 221], steel, 1.7);
const basis = (a, b) => tube([a, 215], [b, 215], 10) + fuss(a) + fuss(b);
const rolle = (a, b, d = 14) =>
  pad(a, b, d) + circle(b, d / 2, blue) + circle(b, d * 0.19, white, ink, 1.5);
const kurbel = (a, r, w) =>
  circle(a, r, dark) + line(a, polar(a, r - 2, w), steel, 2.5) + joint(a, r * 0.52);
const knauf = (p) => circle(p, 3.5, gold, ink, 1.6);
function sitz(x, y, neigung = 0, breite = 43) {
  return (
    tube([x, 214], [x, y + 3], 8, steel) +
    tube([x, 214], [x, y + 24], 13) +
    circle([x, y + 12], 1.5, ink) +
    circle([x, y + 18], 1.5, ink) +
    knauf([x - 7, y + 27]) +
    tube([x - breite * 0.38, y + 5], [x + breite * 0.38, y + 5 + neigung], 9) +
    pad([x - breite / 2, y], [x + breite / 2, y + neigung], 12)
  );
}
function lehne(oben, unten) {
  return (
    tube(add(oben, -5, 0), add(unten, -5, 0)) +
    pad(oben, mix(oben, unten, 0.18), 14) +
    pad(mix(oben, unten, 0.4), unten, 16)
  );
}
const griff = (p) => grip(add(p, -10, 0), add(p, 10, 0));
const griffende = (p, dir = 1) =>
  circle(add(p, 6 * dir, 0), 3.8, dark, ink, 1.6) +
  circle(add(p, 6 * dir, 0), 1.4, steel, "none", 0);

// Die Hände bleiben an den Griffen. Die Ellenbogen folgen aus den Längen
// beider Armsegmente und dem Schulterpunkt in derselben Projektion wie person().
function seitenansicht({ shoulder, hand, farHand, face = 1, spread = 8, ...rest }) {
  const arm = (p, fern) =>
    ik(add(shoulder, (fern ? 1 : -1) * face * spread, fern ? -1 : 0), p, 37, 36, face);
  return person({
    scale: 1.08,
    shoulder,
    hand,
    farHand,
    face,
    spread,
    elbow: arm(hand, false),
    farElbow: arm(farHand, true),
    ...rest,
  });
}

// SS-CPX – zwei unabhängige Hebel, deren Griffe in der Projektion zusammenlaufen.
function brustpresse(t) {
  const a = [182, 23],
    b = [210, 19];
  const hand = polar(a, 88, lerp(102, 59.5, t));
  const farHand = polar(b, 86, lerp(92, 66, t));
  function hebel(achse, griffpunkt, vorne) {
    const knick = [lerp(vorne ? 193 : 232, vorne ? 221 : 250, t), vorne ? 53 : 49];
    const ende = add(griffpunkt, vorne ? lerp(12, 8, t) : 14, 0);
    return (
      tube(achse, knick, 8) +
      tube(knick, ende, 8) +
      tube(ende, griffpunkt, 5) +
      griff(griffpunkt) +
      joint(achse)
    );
  }
  return (
    basis(89, 190) +
    tube([122, 214], [122, 23], 12) +
    tube([123, 111], [150, 131]) +
    tube([123, 67], [140, 66]) +
    tube([122, 23], b, 11) +
    line([90, 67], [144, 37]) +
    line([144, 37], a) +
    kurbel([144, 37], 10, -70 + 75 * t) +
    stack(49, 224, 52, 164, t) +
    hebel(b, farHand, false) +
    lehne([136, 57], [150, 146]) +
    sitz(180, 177) +
    seitenansicht({
      hip: [174, 158],
      shoulder: [164, 93],
      spread: 9,
      head: [162, 68],
      hand,
      farHand,
      vorArm: hebel(a, hand, true),
      knee: [221, 163],
      foot: [225, 215],
      farKnee: [234, 161],
      farFoot: [243, 213],
    }) +
    griffende(hand)
  );
}

// SS-PD – Frontansicht, die beiden Zughebel drehen um die obere Traverse.
function latzug(t) {
  const x = 155,
    dy = lerp(-47, 61, t);
  const links = [x - 26, 62],
    rechts = [x + 26, 62];
  const hand = polar(links, 43, 180 - dy),
    farHand = polar(rechts, 43, dy);
  function zugarm(zentrum, p, seite) {
    const knick = add(mix(zentrum, p, 0.58), 18 * seite, 2);
    const ende = add(p, seite * 11, 5);
    return (
      tube(zentrum, knick, 8) +
      tube(knick, ende, 8) +
      grip(ende, add(p, -10 * seite, -5)) +
      joint(ende, 4) +
      kurbel(zentrum, 11, seite * dy)
    );
  }
  return (
    basis(98, 251) +
    tube([x, 214], [x, 65], 13) +
    tube([x, 110], [257, 110], 10) +
    line([x, 72], [246, 72]) +
    stack(246, 224, 52, 162, t) +
    sitz(x, 181) +
    tube(links, rechts, 12) +
    zugarm(links, hand, -1) +
    zugarm(rechts, farHand, 1) +
    person({
      hip: [x, 162],
      shoulder: [x, 94],
      face: 0,
      spread: 20,
      scale: 1.06,
      elbow: ik([x - 20, 94], hand, 36, 36, -1),
      hand,
      farElbow: ik([x + 20, 93], farHand, 36, 36),
      farHand,
      knee: [x - 24, 168],
      farKnee: [x + 24, 168],
      foot: [x - 25, 215],
      farFoot: [x + 25, 215],
    }) +
    tube([x, 210], [x, 148], 8) +
    knauf([x, 177]) +
    tube([x - 13, 148], [x + 13, 148], 7) +
    rolle([x - 11, 148], [x - 30, 151]) +
    rolle([x + 11, 148], [x + 30, 151])
  );
}

// SPLHR – die Zugstange hebt über die Gegenachse die Scheiben an.
function hohesRudern(t) {
  const a = [89, 105],
    b = [72, 101],
    w = lerp(-40, -8, t);
  const hand = polar(a, 90, w),
    farHand = polar(b, 90, w);
  const arm = (achse, p, vorne) => {
    const ende = add(p, -4, -17),
      scheibe = polar(achse, 41, w + 180);
    return (
      tube(scheibe, achse, 10) +
      tube(achse, ende, 10) +
      tube(ende, add(p, -9, 0), 5) +
      griff(p) +
      joint(achse, 7) +
      plate(scheibe, vorne ? 20 : 16)
    );
  };
  return (
    basis(40, 250) +
    tube([32, 215], b, 10, steel) +
    tube([122, 215], b, 10, steel) +
    arm(b, farHand, false) +
    tube([49, 215], a, 13) +
    tube([141, 215], a, 9) +
    tube(a, b) +
    arm(a, hand, true) +
    tube([251, 215], [251, 113], 10) +
    tube([251, 113], [177, 113]) +
    tube([251, 150], [179, 150], 7) +
    knauf([248, 149]) +
    pad([181, 100], [182, 122], 13) +
    sitz(201, 181) +
    seitenansicht({
      hip: [205, 162],
      shoulder: [202, 94],
      face: -1,
      hand,
      farHand,
      knee: [158, 163],
      foot: [154, 215],
      farKnee: [145, 161],
      farFoot: [134, 213],
    }) +
    rolle([189, 145], [174, 145]) +
    griffende(hand, -1)
  );
}

// Ablagestifte am hinteren Pfosten der beiden scheibenbeladenen Pressen.
function staender(x, y) {
  const stift = (h) => tube([x - 26, h], [x, h], 6, steel) + grip([x - 8, h], [x, h], 8);
  return (
    stift(74) +
    stift(126) +
    stift(178) +
    tube([x, 215], [x, y], 13) +
    box(x - 7, y - 6, 14, 5, 1, dark)
  );
}

// SPLIP – beide Griffe und Scheiben schwenken mit dem Hebel nach oben.
function schraegpresse(t) {
  const a = [145, 34],
    b = [163, 32],
    w = lerp(66, 25, t);
  const hand = polar(a, 89, w),
    farHand = polar(b, 89, w);
  function arm(achse, p, vorne) {
    const scheibe = polar(achse, 63, w - 31),
      anschlag = add(p, 12, -9);
    return (
      tube(achse, scheibe, 11) +
      tube(scheibe, anschlag, 10) +
      tube(anschlag, add(p, 10, 0), 6) +
      griff(p) +
      plate(scheibe, vorne ? 19 : 15) +
      joint(achse, 7)
    );
  }
  return (
    basis(91, 233) +
    staender(94, 31) +
    tube([94, 33], b, 11) +
    tube([94, 98], [146, 98]) +
    tube([94, 159], [171, 146]) +
    tube([94, 209], [159, 148]) +
    arm(b, farHand, false) +
    arm(a, hand, true) +
    lehne([131, 64], [168, 146]) +
    sitz(201, 177, -5) +
    seitenansicht({
      hip: [196, 160],
      shoulder: [168, 98],
      head: [157, 74],
      tilt: -15,
      spread: 9,
      hand,
      farHand,
      knee: [242, 158],
      foot: [254, 215],
      farKnee: [255, 156],
      farFoot: [275, 213],
    }) +
    griffende(hand)
  );
}

// SPLDCP – unter den Achsen drücken, am anderen Ende des Winkelhebels steigt die Last.
function negativpresse(t) {
  const a = [237, 52],
    b = [255, 49],
    w = lerp(137, 108, t);
  const hand = polar(a, 89, w),
    farHand = polar(b, 89, w);
  function arm(achse, p, vorne) {
    const scheibe = polar(achse, 52, w - 90),
      knie = polar(achse, 56, w - 27);
    return (
      tube(achse, knie, 11) +
      tube(knie, p, 9) +
      tube(achse, scheibe, 11) +
      tube(knie, scheibe, 7) +
      griff(p) +
      plate(scheibe, vorne ? 20 : 16) +
      joint(achse, 7)
    );
  }
  return (
    basis(89, 276) +
    staender(89, 28) +
    tube([89, 31], [270, 31], 11) +
    tube([270, 28], [270, 215], 12) +
    tube([89, 144], [270, 144], 9) +
    tube([89, 77], [132, 77]) +
    tube([89, 209], [147, 145]) +
    tube([270, 48], a, 11) +
    arm(b, farHand, false) +
    arm(a, hand, true) +
    lehne([125, 62], [149, 144]) +
    sitz(184, 178, -3) +
    seitenansicht({
      hip: [178, 161],
      shoulder: [158, 96],
      head: [151, 71],
      tilt: -6,
      hand,
      farHand,
      knee: [225, 160],
      foot: [225, 215],
      farKnee: [236, 158],
      farFoot: [246, 213],
    }) +
    griffende(hand)
  );
}

// SS-TP – nach unten drücken, die Ellenbogen bleiben eng neben dem Rumpf.
function dips(t) {
  const a = [109, 158],
    b = [134, 154],
    w = lerp(-35, 2.4, t);
  const hand = polar(a, 72, w),
    farHand = polar(b, 72, w);
  function arm(achse, p) {
    const ende = polar(achse, 52, w + 10);
    return (
      tube(achse, ende, 10) +
      tube(ende, p, 5, steel) +
      joint(ende, 4) +
      kurbel(achse, 11, w) +
      griff(p)
    );
  }
  return (
    basis(103, 187) +
    tube([111, 215], [111, 72], 11) +
    tube([111, 72], [149, 72]) +
    tube([111, 144], [156, 144]) +
    tube([111, 211], [156, 144]) +
    tube([110, 158], b, 12) +
    line([82, 77], [90, 173]) +
    line([90, 173], a) +
    stack(39, 224, 52, 181, t) +
    arm(b, farHand) +
    lehne([150, 67], [155, 145]) +
    sitz(185, 178) +
    seitenansicht({
      hip: [178, 159],
      shoulder: [173, 91],
      spread: 10,
      head: [174, 66],
      hand,
      farHand,
      vorArm: arm(a, hand),
      knee: [226, 163],
      foot: [228, 215],
      farKnee: [240, 161],
      farFoot: [247, 213],
    }) +
    griffende(hand)
  );
}

// Die Ellenbogen liegen bei beiden Armmaschinen in den Drehachsen.
function armhebel(achse, hand, w, seite) {
  const versatz = polar(achse, 32, w + 24 * seite);
  return (
    tube(achse, versatz, 7) + tube(versatz, hand, 5, steel) + kurbel(achse, 11, w) + griff(hand)
  );
}

// SS-BC – Sitz mit Rückenlehne und zwei seitlichen kurzen Armauflagen.
function bizeps(t) {
  const elbow = [176, 121],
    farElbow = [197, 117],
    w = lerp(34, -78, t);
  const hand = polar(elbow, 36, w),
    farHand = polar(farElbow, 36, w);
  return (
    basis(96, 188) +
    tube([117, 215], [117, 71], 11) +
    tube([117, 71], [136, 71]) +
    tube([117, 138], [191, 138]) +
    tube([117, 215], [164, 133]) +
    line([103, 182], elbow) +
    kurbel([103, 182], 11, w) +
    stack(43, 224, 52, 190, t) +
    lehne([137, 59], [151, 148]) +
    sitz(183, 178, -3) +
    pad([176, 115], [187, 127], 13) +
    armhebel(farElbow, farHand, w, 1) +
    seitenansicht({
      hip: [178, 157],
      shoulder: [163, 90],
      head: [161, 65],
      hand,
      farHand,
      elbow,
      farElbow,
      vorArm: pad([152, 111], [166, 131], 14) + armhebel(elbow, hand, w, 1),
      knee: [226, 166],
      foot: [224, 215],
      farKnee: [239, 164],
      farFoot: [244, 213],
    }) +
    griffende(hand)
  );
}

// SS-TE – die geneigte lange Auflage stützt die Oberarme in allen Phasen.
function trizeps(t) {
  const elbow = [185, 104],
    farElbow = [205, 101],
    w = lerp(-76, 17, t);
  const hand = polar(elbow, 36, w),
    farHand = polar(farElbow, 36, w);
  return (
    basis(110, 263) +
    tube([245, 215], [225, 136], 11) +
    tube([225, 136], [166, 113], 10) +
    tube([225, 136], farElbow, 8) +
    tube([225, 136], elbow, 8) +
    tube([225, 136], [266, 136], 10) +
    line([262, 184], [233, 184]) +
    line([233, 184], farElbow) +
    kurbel([233, 184], 10, w) +
    stack(253, 224, 53, 185, t) +
    sitz(151, 178, -7) +
    armhebel(farElbow, farHand, w, -1) +
    pad([154, 101], [192, 119], 14) +
    armhebel(elbow, hand, w, -1) +
    seitenansicht({
      hip: [146, 158],
      shoulder: [159, 88],
      head: [166, 64],
      tilt: 9,
      hand,
      farHand,
      elbow,
      farElbow,
      knee: [192, 155],
      foot: [184, 215],
      farKnee: [206, 153],
      farFoot: [203, 213],
    }) +
    griffende(hand)
  );
}

// SS-LR – die Polster liegen außen an und schwenken synchron zu den Oberarmen.
function seitheben(t) {
  const x = 155,
    w = lerp(76, 1, t);
  function seite(dir) {
    const achse = [x + dir * 20, dir === 1 ? 92 : 93],
      winkel = dir === 1 ? w : 180 - w;
    const elbow = polar(achse, 37, winkel);
    const hand = add(elbow, dir * (5 + 9 * t), 19);
    const polster = polar(polar(achse, 33, winkel), 13, winkel - 90 * dir);
    const lager = polar(polster, 12, winkel - 90 * dir);
    const halter = add(hand, dir * 11, 0);
    const hebel =
      tube(achse, lager, 9) +
      tube(lager, halter, 7) +
      grip(halter, add(hand, -dir * 8, 0)) +
      joint(lager, 5) +
      kurbel(achse, 12, winkel) +
      pad(polar(polster, -8, winkel), polar(polster, 8, winkel), 12);
    return { elbow, hand, hebel };
  }
  const links = seite(-1),
    rechts = seite(1);
  return (
    basis(91, 252) +
    tube([x, 215], [x, 92], 12) +
    tube([x - 22, 92], [x + 22, 92], 12) +
    tube([x, 134], [262, 134], 11) +
    line([x, 85], [240, 85]) +
    line([240, 85], [263, 65]) +
    kurbel([240, 85], 8, w) +
    stack(254, 224, 52, 188, t) +
    sitz(x, 181) +
    pad([x - 16, 114], [x + 16, 114], 22) +
    links.hebel +
    rechts.hebel +
    person({
      hip: [x, 162],
      shoulder: [x, 93],
      face: 0,
      spread: 20,
      scale: 1.06,
      elbow: links.elbow,
      hand: links.hand,
      farElbow: rechts.elbow,
      farHand: rechts.hand,
      knee: [x - 22, 169],
      farKnee: [x + 22, 169],
      foot: [x - 26, 215],
      farFoot: [x + 26, 215],
    })
  );
}

// Geräte jeweils mittig ausrichten und am Boden verankern.
const mitte =
  (szene, x, faktor = 1) =>
  (t) =>
    group(szene(t), "translate(180 226) scale(" + faktor + ") translate(" + -x + " -226)");
export const szenen = {
  dual_axis_press: mitte(brustpresse, 154),
  pulldown_machine: mitte(latzug, 186, 1.04),
  high_row: mitte(hohesRudern, 138, 1.03),
  incline_press_machine: mitte(schraegpresse, 179),
  decline_press_machine: mitte(negativpresse, 190, 1.03),
  seated_dip: mitte(dips, 150, 1.14),
  curl_machine: mitte(bizeps, 150, 1.09),
  extension_machine: mitte(trizeps, 204, 1.12),
  lateral_machine: mitte(seitheben, 189, 1.1),
};
