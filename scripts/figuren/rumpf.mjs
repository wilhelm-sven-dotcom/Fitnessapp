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
  grip,
  joint,
  stack,
  group,
  person,
  ink,
  white,
  dark,
  steel,
  gold,
  blue,
  orange,
} from "./zeichen.mjs";

const fuss = (x, y = 219) => box(x - 11, y - 2, 22, 8, 3, dark);
const stift = (p) => circle(p, 3.4, gold, ink, 1.6);
const tritt = (x, y) =>
  tube([x - 11, y], [x + 11, y], 6, dark) +
  [-6, 0, 6].map((dx) => line([x + dx, y - 2], [x + dx - 2, y + 1], steel, 1.5)).join("");
const rolle = (p, r = 9) => circle(p, r, blue) + joint(p, r * 0.42);

// Der Kniestütz gleitet auf der Führung. Wenn er steigt, sinkt das Gegengewicht.
function hilfe(x, y, hub) {
  return (
    tube([x, 218], [266, 218], 10) +
    line([x - 8, 212], [260, 212], ink, 2) +
    tube([x, 218], [x, 103], 8, steel) +
    joint([x, 211], 7) +
    stack(250, 221, 52, 164, 1 - hub) +
    box(x - 9, y - 3, 18, 19, 3, white) +
    stift([x, y + 10]) +
    pad([x - 22, y], [x + 22, y], 11)
  );
}

function klimmzug(t) {
  const y = lerp(96, 56, t);
  const seite = (s) => {
    const p = (dx, yy) => [157 + s * dx, yy];
    return (
      fuss(p(68, 0)[0]) +
      tube(p(68, 218), p(68, 56), 10) +
      tube(p(68, 56), p(54, 25), 10) +
      tube(p(54, 25), p(26, 40), 7) +
      grip(p(29, 42), p(54, 50), 6) +
      tube(p(68, 108), p(39, 108), 7) +
      grip(p(44, 108), p(32, 108), 7) +
      joint(p(68, 108), 5) +
      tube(p(68, 190), p(51, 190), 7) +
      tritt(p(50, 0)[0], 186)
    );
  };
  const hand = [117, 46],
    farHand = [197, 46];
  return (
    tube([89, 217], [225, 217]) +
    tube([103, 25], [211, 25]) +
    tube([89, 103], [225, 103], 7) +
    seite(-1) +
    seite(1) +
    hilfe(157, y + 101, t) +
    person({
      face: 0,
      spread: 15,
      scale: 0.85,
      hip: [157, y + 51],
      shoulder: [157, y],
      hand,
      farHand,
      elbow: ik([142, y], hand, 28, 27, -1),
      farElbow: ik([172, y - 1], farHand, 28, 27, 1),
      knee: [146, y + 89],
      farKnee: [168, y + 89],
      foot: [146, y + 99],
      farFoot: [168, y + 99],
    }) +
    pad([135, y + 101], [179, y + 101], 14)
  );
}

function dipMitHilfe(t) {
  const hip = mix([164, 109], [155, 135], t);
  const shoulder = polar(hip, 53, -100 - 17 * t);
  const hand = [162, 111],
    farHand = [153, 107];
  const knee = [150, hip[1] + Math.sqrt(39 ** 2 - (hip[0] - 150) ** 2)];
  return (
    tube([76, 218], [179, 218]) +
    fuss(76) +
    fuss(179) +
    tube([76, 218], [76, 52], 10) +
    tube([76, 52], [94, 19], 10) +
    tube([94, 19], [128, 19]) +
    grip([112, 19], [138, 19]) +
    tube([76, 107], [153, 107], 7) +
    grip([137, 107], [163, 107]) +
    tube([76, 181], [107, 181]) +
    tritt(108, 177) +
    hilfe(155, knee[1] + 12, 1 - t) +
    person({
      face: -1,
      scale: 0.88,
      hip,
      shoulder,
      hand,
      farHand,
      knee,
      foot: add(knee, 39, 1),
      elbow: ik(add(shoulder, 4, 0), hand, 29, 27, -1),
      farElbow: ik(add(shoulder, -4, -1), farHand, 29, 27, -1),
      shoe: -64,
      tilt: -5 - 8 * t,
      vorArm: tube([92, 111], [147, 111], 8) + grip([145, 111], [175, 111]),
    }) +
    tube([92, 218], [92, 58]) +
    tube([92, 58], [109, 26]) +
    tube([109, 26], [125, 26], 7) +
    grip([115, 26], [134, 26]) +
    joint([92, 111]) +
    tritt(95, 201)
  );
}

function barren(t) {
  const hip = mix([174, 107], [180, 132], t);
  const shoulder = polar(hip, 60, -82 + 14 * t);
  const hand = [176, 109],
    farHand = [187, 105];
  const knee = polar(hip, 44, 88 + 3 * t);
  const stand = (x, y) =>
    tube([x - 31, y], [x + 111, y], 10) +
    tube([x - 12, y], [x + 15, y - 110]) +
    tube([x + 36, y], [x, y - 97], 8) +
    tube([x, y - 97], [x + 1, y - 110]) +
    tube([x + 1, y - 110], [x + 48, y - 110]) +
    pad([x + 5, y - 120], [x + 29, y - 120], 8) +
    grip([x + 38, y - 111], [x + 45, y - 130]) +
    joint([x + 10, y - 77], 5);
  return group(
    stand(111, 215) +
      tube([158, 105], [199, 105], 7, dark) +
      tube([105, 211], [149, 211]) +
      pad([108, 67], [109, 121], 15) +
      person({
        hip,
        shoulder,
        knee,
        hand,
        farHand,
        foot: polar(knee, 44, 167 - 2 * t),
        elbow: ik(add(shoulder, -4, 0), hand, 33, 30),
        farElbow: ik(add(shoulder, 4, -1), farHand, 33, 30),
        shoe: 61,
        tilt: 4 + 8 * t,
        vorArm: grip([140, 109], [193, 109], 7),
      }) +
      stand(90, 219) +
      tritt(99, 182) +
      fuss(67) +
      fuss(193),
    "translate(30 0)",
  );
}

function knieheben(t) {
  const hip = [150 + 8 * t, 110 - 4 * t];
  const knee = polar(hip, 45, 75 - 85 * t);
  // Das Knie beugt sich zuerst, das Becken rollt am Ende leicht mit.
  const foot = polar(knee, 44, 111 - 11 * t + 7 * Math.sin(Math.PI * t));
  const rahmen = (x, y) =>
    tube([x - 36, y], [x + 108, y], 10) +
    tube([x, y], [x - 6, y - 77], 11) +
    tube([x - 6, y - 77], [x + 6, y - 113], 11) +
    tube([x + 6, y - 113], [x + 45, y - 116], 8) +
    tube([x + 45, y - 116], [x + 76, y - 123], 8) +
    pad([x + 47, y - 128], [x + 67, y - 132], 11) +
    grip([x + 76, y - 123], [x + 81, y - 156]) +
    joint([x, y - 93]) +
    tube([x, y - 21], [x + 17, y - 21], 7) +
    tritt(x + 18, y - 26);
  return group(
    rahmen(111, 211) +
      tube([106, 211], [161, 211]) +
      circle([124, 81], 26, blue) +
      circle([124, 81], 21, "none", ink, 1) +
      rahmen(98, 219) +
      fuss(66) +
      fuss(200) +
      person({
        hip,
        knee,
        foot,
        shoulder: [151, 48],
        head: [154, 26],
        tilt: 3,
        elbow: [145, 80],
        hand: [178, 73],
        farElbow: [158, 73],
        farHand: [191, 66],
        shoe: 14 - 5 * t,
      }) +
      pad([145, 92], [165, 88], 10),
    "translate(32 0)",
  );
}

// Lokale Achsen der Polster und Hebel. Der Ursprung liegt im jeweiligen Drehpunkt.
const achsen =
  (p, winkel) =>
  (laengs, quer = 0) =>
    polar(polar(p, laengs, winkel), quer, winkel + 90);

function bauchmaschine(t) {
  const drehpunkt = [178, 134],
    winkel = -98 + 44 * t;
  const p = achsen(drehpunkt, winkel);
  const shoulder = p(49),
    elbow = p(29, 27),
    hand = p(61, 31);
  const head = polar(shoulder, 23, winkel + 6 + 6 * t);
  return group(
    tube([91, 218], [211, 218], 10) +
      fuss(211) +
      tube([204, 218], [191, 170]) +
      tube([99, 150], [184, 150], 10) +
      stack(49, 221, 55, 193, t) +
      tube([132, 218], [132, 139], 9) +
      joint([132, 139], 12) +
      tube([132, 139], drehpunkt, 10) +
      tube([193, 171], [234, 185], 8) +
      tube([194, 198], [215, 211], 8) +
      pad([157, 168], [211, 168], 15) +
      pad([157, 150], [157, 127], 12) +
      tube(drehpunkt, p(45, -23), 11) +
      pad(p(24, -20), p(46, -20), 11) +
      tube(p(42, -24), p(22, 38), 8) +
      tube(p(22, 38), p(65, 40), 6) +
      grip(p(53, 40), p(70, 40)) +
      tube(p(20, 27), p(64, 31), 6) +
      grip(p(53, 31), p(70, 31)) +
      person({
        hip: [178, 149],
        shoulder,
        elbow,
        hand,
        head,
        tilt: winkel + 96,
        knee: [227, 151],
        foot: [216, 199],
        shoe: 9,
        scale: 1.07,
        farElbow: p(29, 36),
        farHand: p(61, 40),
      }) +
      tube(p(9, -23), p(22, 26), 6) +
      pad(p(17, 21), p(18, 33), 10) +
      joint(p(9, -23), 7) +
      stift(p(7, -23)) +
      rolle([238, 185], 10) +
      rolle([206, 210], 9),
    "translate(23 0)",
  );
}

function rotation(t) {
  // Frontansicht des Insignia-Drehsitzes. Knie und seitliche Widerlager drehen
  // zusammen um die senkrechte Achse der Wirbelsäule. Die Schulterstützen bleiben fest.
  const a = ((-21 + 42 * t) * Math.PI) / 180;
  const sitz = (breite, tiefe, y) => [
    209 + breite * Math.cos(a) + tiefe * Math.sin(a),
    y + 0.33 * (tiefe * Math.cos(a) - breite * Math.sin(a)),
  ];
  const flanke = (s) => {
    const p = sitz(32 * s, 33, 146);
    return (
      tube(sitz(16 * s, 9, 164), add(p, 0, 7), 7) +
      pad(add(p, 0, -16), add(p, 0, 5), 12) +
      joint(add(p, 0, 4), 4)
    );
  };
  const buegel = (s) => {
    const x = 209 + 29 * s;
    return (
      tube([x, 43], [x, 75], 9) +
      joint([x, 43], 6) +
      pad([x, 72], [x, 89], 13) +
      grip([x + 7 * s, 72], [x + 7 * s, 48])
    );
  };
  return (
    tube([104, 217], [281, 217], 11) +
    tube([281, 217], [281, 44], 12) +
    tube([106, 104], [281, 104], 9) +
    stack(57, 221, 57, 198, t) +
    fuss(281) +
    tube([177, 43], [281, 43], 9) +
    box(267, 34, 24, 45, 7) +
    joint([279, 44]) +
    stift([280, 69]) +
    buegel(-1) +
    buegel(1) +
    tube([209, 166], [209, 217], 14, steel) +
    box(179, 167, 60, 13, 5, dark) +
    stift(sitz(0, 27, 164)) +
    pad(sitz(-28, 17, 154), sitz(28, 17, 154), 15) +
    person({
      face: 0,
      scale: 1.12,
      spread: 19,
      hip: [209, 139],
      shoulder: [209, 72],
      elbow: [167, 94],
      farElbow: [251, 94],
      hand: [173, 60],
      farHand: [245, 60],
      knee: sitz(-16, 49, 134),
      farKnee: sitz(16, 49, 134),
      foot: sitz(-16, 47, 184),
      farFoot: sitz(16, 47, 184),
      shoe: -6,
      farShoe: 6,
    }) +
    flanke(-1) +
    flanke(1) +
    fuss(209)
  );
}

// Arme liegen über Kreuz vor der Brust. In der Seitenansicht sind die
// Unterarme dabei verkürzt zu sehen, der Kopf bleibt frei.
function brust(shoulder, winkel, face, k) {
  const p = achsen(shoulder, winkel);
  return {
    elbow: p(-28 * k, face * 18 * k),
    hand: p(-3 * k, face * 12 * k),
    farElbow: p(-23 * k, face * 25 * k),
    farHand: p(0, face * 9 * k),
  };
}

function rueckenstrecken(t) {
  const hip = [173, 147],
    foot = [90, 193],
    winkel = -124 + 34 * t;
  const p = achsen(hip, winkel),
    shoulder = p(65);
  return (
    tube([81, 218], [262, 218], 10) +
    fuss(81) +
    tube([171, 216], [163, 165], 10) +
    tube([199, 218], [191, 128], 10) +
    tube([104, 218], [78, 198], 9) +
    grip([65, 191], [99, 210], 8) +
    tube([197, 149], [263, 149], 9) +
    stack(253, 221, 56, 194, t) +
    tube([197, 149], p(8, 24), 11) +
    tube(p(8, 24), p(56, 24), 10) +
    joint(p(8, 24), 12) +
    joint(p(56, 24), 7) +
    pad([135, 166], [178, 166], 16) +
    pad([193, 147], [193, 128], 13) +
    person({
      hip,
      shoulder,
      ...brust(shoulder, winkel, -1, 1.08),
      knee: ik(hip, foot, 52, 50),
      foot,
      shoe: 29,
      head: polar(shoulder, 24, winkel - 3),
      face: -1,
      scale: 1.08,
      tilt: winkel + 89,
    }) +
    rolle(p(55, 22), 12) +
    stift(p(16, 23))
  );
}

function wiege(t) {
  const achse = [178, 147],
    winkel = -14 - 33 * t;
  const p = achsen(polar(achse, 15, winkel - 90), winkel);
  const sitzwinkel = -14 + 12 * t;
  const sitz = achsen(polar(achse, 15, sitzwinkel - 90), sitzwinkel);
  const hip = sitz(-19),
    shoulder = p(54),
    head = p(81);
  const hand = p(74, -36),
    foot = [75, 120];
  return (
    tube([61, 218], [281, 218], 10) +
    fuss(61) +
    fuss(281) +
    tube([61, 218], [61, 97], 11) +
    tube([61, 97], [78, 83], 10) +
    grip([73, 86], [84, 76]) +
    grip([61, 125], [77, 125]) +
    tube([281, 218], [188, 156], 10) +
    tube([61, 218], [166, 155], 10) +
    tube([178, 147], [178, 218], 10) +
    tube(sitz(-48, 28), sitz(4, 28), 8) +
    pad(sitz(-47, 22), sitz(3, 22), 14) +
    tube(p(0, 28), p(88, 28), 9) +
    pad(p(16, 22), p(61, 22), 13) +
    pad(p(74, 20), p(91, 20), 14) +
    tube(p(96, 25), p(105, -25), 6) +
    tube(p(105, -25), p(83, -36), 6) +
    grip(p(89, -33), p(76, -39)) +
    tube(p(93, 25), p(103, -19), 6) +
    tube(p(103, -19), p(74, -36), 6) +
    grip(p(83, -31), p(66, -41)) +
    person({
      hip,
      shoulder,
      head,
      tilt: winkel + 93,
      face: -1,
      scale: 1.19,
      knee: ik(hip, foot, 54, 53),
      foot,
      shoe: 72,
      hand,
      elbow: p(36, -34),
      farHand: p(83, -36),
      farElbow: p(45, -36),
    }) +
    joint(achse, 10) +
    rolle([74, 133], 8)
  );
}

function negativbank(t) {
  const hip = [174, 113],
    bank = achsen(hip, -16),
    winkel = 164 + 28 * t;
  const laenge = 75 - 6 * t,
    p = achsen(hip, winkel);
  const shoulder = p(laenge);
  const head = polar(shoulder, 27, winkel + 1 + 17 * t);
  // Beim Abheben der Schulterblätter bleibt die Lendenpartie auf der Bank.
  const ruecken = "M" + p(0, -14.9) + "Q" + p(29, -15.9 - 18 * t) + " " + p(laenge, -17.4);
  return group(
    tube([51, 218], [276, 218], 10) +
      fuss(51) +
      fuss(276) +
      tube([53, 218], bank(-99, 27), 10) +
      tube([268, 218], bank(59, 27), 10) +
      tube(bank(-112, 31), bank(58, 31), 11) +
      pad(bank(-114, 23), bank(53, 23), 15) +
      joint(bank(-100, 34)) +
      joint(bank(49, 31)) +
      tube(bank(52, 31), [276, 135], 9) +
      tube([276, 135], [248, 125], 8) +
      person({
        hip,
        shoulder,
        head,
        tilt: winkel - 262 + 9 * t,
        ...brust(shoulder, winkel, 1, 1.24),
        knee: [227, 87],
        foot: [258, 135],
        shoe: -28,
        scale: 1.24,
        vorArm:
          path(ruecken + "L" + p(laenge, -13) + "L" + p(0, -11) + "Z", orange, "none") +
          path(ruecken, "none", ink, 2.35),
      }) +
      rolle([263, 115], 13) +
      stift(bank(33, 31)),
    "translate(12 0)",
  );
}

export const szenen = {
  assisted_chin: klimmzug,
  assisted_dip: dipMitHilfe,
  station_dips: barren,
  knee_raise: knieheben,
  crunch_machine: bauchmaschine,
  torso_rotation: rotation,
  seated_back_extension: rueckenstrecken,
  rocking_crunch: wiege,
  decline_crunch: negativbank,
};
