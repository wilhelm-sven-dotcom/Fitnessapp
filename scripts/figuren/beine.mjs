import {
  add,
  mix,
  lerp,
  polar,
  ik,
  line,
  path,
  group,
  box,
  circle,
  tube,
  pad,
  grip,
  joint,
  plate,
  stack,
  person,
  ink,
  white,
  blue,
  gold,
  steel,
  dark,
} from "./zeichen.mjs";

// Schutzkappen, Verstellbolzen, geriffelte Tritte und Lager sind bei den
// unterschiedlichen Stationen von derselben Bauart.
const reihe = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const kappe = (x) => box(x - 12, 218, 24, 7, 3, dark);
const rahmen = (x, y) => tube([x, 215], [y, 215], 10) + kappe(x) + kappe(y);
const rastung = (p) => circle(p, 3.8, gold, ink, 1.7);
const loecher = (a, b, n) => reihe(n, (i) => circle(mix(a, b, i / (n - 1)), 1.45, ink, "none"));
const tritt = (a, b, n = 5) =>
  tube(a, b, 7, dark) + reihe(n, (i) => circle(mix(a, b, i / (n - 1)), 1.3, steel, "none"));
const lager = (p, r = 13) =>
  circle(p, r, steel) +
  reihe(7, (i) => circle(polar(p, r - 3, 45 * i), 1.3, ink, "none")) +
  joint(p);

function linearLegPress(t) {
  // In der schrägen Führung verschieben sich Schlitten, Scheiben und Füße
  // gemeinsam. Nur das Knie dreht zwischen dem festen Sitz und dem Knöchel.
  const hip = [111, 164],
    shoulder = [72, 111],
    foot = mix([176, 143], [204, 115], t);
  const knee = ik(add(hip, -3, 0), foot, 57, 56, -1),
    farFoot = add(foot, 8, -17);
  const farKnee = ik(add(hip, 3, -1), farFoot, 60, 59, -1);
  const front = add(foot, 41, 17),
    hinten = add(foot, 10, -17);
  const mitte = polar(foot, 14, 34),
    oben = polar(mitte, 38, -56),
    unten = polar(mitte, 16, 124);
  const last = add(foot, 63, -7),
    aufnahme = add(foot, 39, -53);
  const hand = [111, 169];
  return (
    rahmen(42, 328) +
    tube([48, 215], [42, 139], 10) +
    tube([45, 145], [101, 198]) +
    tube([103, 215], [103, 186], 10) +
    tube([46, 140], [81, 190], 11) +
    tube([81, 190], [139, 184], 11) +
    pad([38, 102], [93, 178], 17) +
    pad([95, 181], [137, 176], 14) +
    joint([94, 193]) +
    rastung([48, 155]) +
    tube([295, 215], [295, 17]) +
    tube([327, 215], [327, 43], 11) +
    tube([206, 214], [326, 177]) +
    tube([295, 17], [327, 43]) +
    tube([105, 207], [295, 17], 10) +
    tube([163, 214], [331, 46], 12) +
    line([164, 214], [332, 46], steel, 3) +
    joint([295, 17], 5) +
    joint([327, 43], 5) +
    tube(add(hinten, -11, 11), add(hinten, 11, -11), 15, steel) +
    tube(hinten, aufnahme, 10) +
    tube(aufnahme, last, 9, steel) +
    plate(add(aufnahme, -7, 0), 19) +
    plate(aufnahme, 19) +
    tube(add(front, -15, 15), add(front, 15, -15), 17, steel) +
    joint(add(front, 12, -12), 5) +
    joint(add(front, -12, 12), 5) +
    tube(front, last, 11) +
    tube(last, mitte, 11) +
    tube(add(unten, 9, -3), add(oben, 9, -3), 17, steel) +
    tritt(unten, oben, 7) +
    tube([101, 191], hand, 6) +
    grip(add(hand, -5, 9), add(hand, 6, -13)) +
    person({
      hip,
      shoulder,
      knee,
      foot,
      farFoot,
      farKnee,
      hand,
      elbow: [77, 151],
      farHand: [121, 166],
      farElbow: [88, 147],
      shoe: -56,
      tilt: -15,
      scale: 1.13,
    }) +
    plate(last, 22) +
    plate(add(last, 8, 0), 22) +
    tube(add(last, 8, 0), add(last, 29, 0), 5, steel)
  );
}

function sitz() {
  return (
    tube([116, 212], [150, 144], 12) +
    tube([170, 212], [169, 144], 10) +
    tube([124, 135], [192, 144], 10) +
    tube([104, 61], [124, 135], 9) +
    loecher([125, 194], [139, 166], 5) +
    rastung([125, 180]) +
    pad([110, 51], [132, 128], 17) +
    pad([135, 141], [188, 138], 14)
  );
}

function seatedLegCurl(t) {
  const hip = [148, 124],
    shoulder = [128, 60],
    knee = [202, 120];
  const winkel = lerp(3, 104, t),
    foot = polar(knee, 55, winkel);
  // Die Rolle bleibt immer auf der Rückseite des Unterschenkels.
  const rolle = polar(polar(knee, 44, winkel), 15, winkel + 90);
  const hand = [158, 102];
  return (
    rahmen(50, 273) +
    tube([85, 134], [128, 134]) +
    stack(26, 220, 68, 192, t) +
    sitz() +
    tube([270, 214], [243, 147], 11) +
    tube([243, 147], knee, 10) +
    tube([212, 122], [216, 99], 7) +
    tube([216, 99], [162, 99], 7) +
    pad([163, 107], [190, 104], 12) +
    grip([148, 103], [178, 100], 6) +
    tube(knee, rolle, 9) +
    pad(rolle, add(rolle, 13, -2), 18) +
    person({
      hip,
      shoulder,
      knee,
      foot,
      hand,
      elbow: [124, 96],
      farHand: [174, 101],
      farElbow: [142, 94],
      shoe: winkel - 88,
      tilt: -5,
      scale: 1.1,
    }) +
    tube(rolle, knee, 6) +
    circle(rolle, 10, blue) +
    joint(rolle, 5) +
    lager(knee, 12) +
    rastung([216, 99])
  );
}

function gluteKickback(t) {
  const hip = [198, 112],
    shoulder = [232, 58],
    foot = [lerp(180, 130, t), 184];
  const knee = ik(add(hip, -3, 0), foot, 50, 49, -1);
  const farFoot = [213, 207],
    farKnee = ik(add(hip, 3, -1), farFoot, 50, 49, -1);
  const hand = [286, 72],
    schlitten = add(foot, -13, 15);
  return (
    rahmen(39, 296) +
    stack(33, 219, 66, 182, t) +
    tube([37, 215], [37, 180], 11) +
    tube([243, 213], [243, 187], 9) +
    tube([37, 187], [244, 187], 4, steel) +
    tube([37, 201], [242, 201], 5, steel) +
    tube([291, 214], [276, 105], 13) +
    tube([277, 105], [251, 77], 10) +
    tube([277, 104], [300, 84], 8) +
    grip([300, 88], [298, 51], 7) +
    tube([269, 95], [285, 85], 8) +
    grip([286, 87], [284, 51], 7) +
    loecher([280, 127], [286, 176], 6) +
    rastung([281, 143]) +
    pad([227, 102], [253, 63], 16) +
    joint([276, 104], 7) +
    tritt([198, 220], [244, 220], 8) +
    box(schlitten[0] - 17, 192, 34, 15, 5, white) +
    tube(schlitten, add(foot, -17, -3), 8) +
    pad(add(foot, -11, -7), add(foot, -14, 6), 10) +
    grip(add(foot, -11, 8), add(foot, 6, 13), 5) +
    person({
      hip,
      shoulder,
      knee,
      foot,
      farKnee,
      farFoot,
      hand,
      elbow: [252, 88],
      farHand: [299, 66],
      farElbow: [264, 85],
      shoe: lerp(14, 32, t),
      farShoe: 0,
      tilt: 17,
      scale: 1.04,
    }) +
    joint(schlitten, 5)
  );
}

function gluteBridge(t) {
  // Das Rückenpolster schwenkt um das Schulterlager. Die Schulter bleibt
  // dabei auf einer Höhe, der Beckengurt bewegt sich mit der Hüfte.
  const winkel = lerp(39, 0, t);
  const shoulder = [77, 104],
    hip = polar(shoulder, 66, winkel);
  const foot = [194, 155],
    knee = ik(add(hip, -3, 0), foot, 54, 52, -1);
  const farFoot = add(foot, 11, -3),
    farKnee = ik(add(hip, 3, -1), farFoot, 56, 52, -1);
  const ort = (x, y) => polar(polar(shoulder, x, winkel), y, winkel + 90);
  const hand = ort(47, -14),
    elbow = ik(add(shoulder, -4, 0), hand, 34, 32, 1);
  return (
    rahmen(50, 305) +
    line(ort(58, 19), [245, 191], ink, 2) +
    line([245, 191], [273, 186]) +
    tube([246, 196], [262, 193], 6) +
    joint([245, 191], 6) +
    stack(260, 220, 66, 192, t) +
    tube([49, 211], [77, 118], 12) +
    tube([89, 214], [77, 124], 9) +
    tube([76, 119], [48, 120]) +
    joint([77, 120]) +
    tube([203, 215], [212, 170], 11) +
    tube([210, 171], [263, 173], 10) +
    tube([174, 175], [232, 164], 9) +
    tritt([172, 172], [232, 161], 9) +
    tube(ort(-24, 26), ort(55, 26), 9) +
    tube(ort(55, 26), ort(63, 5), 9) +
    pad(ort(-28, 19), ort(69, 19), 15) +
    person({
      shoulder,
      hip,
      knee,
      foot,
      farFoot,
      farKnee,
      hand,
      elbow,
      tilt: winkel - 75,
      shoe: -10,
      head: ort(-24, -3),
      farElbow: ort(27, -6),
      farHand: ort(57, -17),
      scale: 1.09,
    }) +
    tube(ort(59, 17), ort(61, -14), 9, dark) +
    pad(ort(54, -14), ort(70, -14), 10) +
    joint(ort(59, 17), 6) +
    grip(ort(53, -14), ort(48, -14), 4)
  );
}

function hueftmaschine(t, innen) {
  // Frontalansicht. Die beiden Beinschlitten rotieren spiegelbildlich.
  // Oberschenkel zeigen nach vorn, ihre Projektion verkürzt sich beim Öffnen.
  const mitte = 150,
    hip = [mitte, 118],
    shoulder = [mitte, 54];
  const winkel = lerp(innen ? 67 : 8, innen ? 15 : 67, t);
  const [radius, tiefe] = polar([0, 0], 54, winkel);
  const knie = (s) => [mitte + s * (8 + tiefe), hip[1] + radius * 0.62];
  const fuss = (s) => add(knie(s), s * 3, 50);
  const griff = (s) => [mitte + s * 46, 104];
  const post = (s) => add(knie(s), s * (innen ? -15 : 15), 0);
  const seiten = (fn) => fn(-1) + fn(1);
  const rueckwand =
    rahmen(85, 300) +
    tube([150, 189], [260, 197], 9) +
    stack(259, 220, 66, 192, t) +
    tube([150, 215], [150, 102], 14) +
    tube([150, 211], [232, 211], 9) +
    box(122, 42, 56, 89, 13, blue) +
    box(112, 122, 76, 15, 6, blue) +
    seiten(
      (s) =>
        tube([mitte + s * 14, 139], [mitte + s * 47, 130], 8) +
        tube([mitte + s * 47, 130], griff(s), 7) +
        grip(add(griff(s), 0, -9), add(griff(s), 0, 7), 7),
    );
  const schlitten = seiten((s) => {
    const basis = [mitte + s * 11, 164],
      stuetze = add(post(s), 0, 26);
    return (
      tube(basis, stuetze, 8) +
      tube(stuetze, post(s), 7) +
      tube(stuetze, add(fuss(s), 0, 12), 6) +
      joint(stuetze, 5) +
      tritt(add(fuss(s), -11, 13), add(fuss(s), 11, 13), 4)
    );
  });
  return (
    rueckwand +
    schlitten +
    joint([150, 164], 8) +
    person({
      hip,
      shoulder,
      face: 0,
      elbow: [113, 81],
      hand: griff(-1),
      knee: knie(-1),
      foot: fuss(-1),
      farElbow: [187, 81],
      farHand: griff(1),
      farKnee: knie(1),
      farFoot: fuss(1),
      scale: 1.06,
    }) +
    path("M136 104 Q150 106 164 104 L167 120 L150 128 L133 120 Z", "#30333b", "none") +
    path("M132 108 L136 104 Q150 106 164 104 L168 108 M150 119 V129", "none", ink, 1.8) +
    seiten(
      (s) =>
        pad(add(post(s), 0, -13), add(post(s), 0, 8), 10) +
        circle(add(post(s), 0, 8), 2.3, white, ink, 1.3),
    )
  );
}

function kneelingCurl(t) {
  const hip = [158, 102],
    shoulder = [205, 58],
    knee = [172, 153];
  const winkel = lerp(96, 182, t),
    foot = polar(knee, 51, winkel);
  const rolle = polar(polar(knee, 41, winkel), 15, winkel + 90);
  const last = polar(knee, 91, winkel + 56),
    hand = [261, 69];
  return (
    rahmen(106, 293) +
    tube([276, 215], [247, 92], 11) +
    tube([286, 214], [203, 148], 10) +
    tube([119, 215], [218, 106], 12) +
    tube([216, 109], [217, 90]) +
    tube([202, 91], [258, 91], 9) +
    pad([212, 88], [249, 88], 13) +
    tube([247, 91], [263, 80], 8) +
    grip([260, 52], [262, 81], 7) +
    tube([249, 94], [275, 78], 8) +
    grip([274, 78], [273, 51], 7) +
    loecher([257, 129], [266, 168], 5) +
    rastung([262, 151]) +
    tube([149, 174], [203, 159], 11) +
    pad([149, 168], [202, 155], 13) +
    tube([204, 154], [204, 118], 10) +
    pad([196, 139], [197, 119], 12) +
    tube(knee, last, 9) +
    plate(add(last, 6, 0), 18) +
    plate(last, 18) +
    tube(add(last, -15, 0), last, 5, steel) +
    person({
      hip,
      shoulder,
      knee,
      foot,
      hand,
      elbow: [222, 76],
      farFoot: [152, 156],
      farKnee: [196, 143],
      farElbow: [236, 74],
      farHand: [274, 65],
      shoe: winkel - 86,
      farShoe: 85,
      tilt: 25,
      scale: 1.05,
    }) +
    tube(knee, rolle, 7) +
    circle(rolle, 10, blue) +
    joint(rolle, 5) +
    lager(knee, 11)
  );
}

function calfExtension(t) {
  const hip = [148, 124],
    shoulder = [129, 60],
    knee = [202, 123],
    foot = [255, 140];
  const shoe = lerp(-107, -52, t);
  // Festes Knie, bewegliches Sprunggelenk. Die Fußplatte liegt nur unter
  // den Ballen, die Ferse bleibt frei.
  const ballen = polar(polar(foot, 13, shoe), 15, shoe + 90);
  const auflage = (p) => polar(ballen, p, shoe);
  const hebel = [252, 177],
    spindel = mix(hebel, ballen, 0.68);
  const hand = [141, 124];
  return (
    rahmen(50, 283) +
    tube([85, 134], [128, 134]) +
    stack(26, 220, 68, 192, t) +
    sitz() +
    tube([273, 212], [252, 177], 12) +
    tube([252, 177], [204, 189], 9) +
    tube([204, 189], [165, 165], 8) +
    tube(hebel, ballen, 6, steel) +
    tube(hebel, spindel, 11) +
    lager(hebel) +
    tube(auflage(-6), auflage(16), 11) +
    tritt(auflage(-5), auflage(15), 5) +
    tube([143, 150], [141, 123], 8) +
    grip([131, 124], [153, 124], 6) +
    person({
      hip,
      shoulder,
      knee,
      foot,
      hand,
      elbow: [118, 96],
      shoe,
      farFoot: add(foot, -5, -5),
      farHand: [154, 121],
      farElbow: [144, 94],
      tilt: -5,
      scale: 1.13,
    })
  );
}

function smithSquat(t) {
  const shoulder = [180, lerp(65, 116, t)],
    hip = polar(shoulder, 60, lerp(99, 123, t));
  const foot = [172, 215],
    farFoot = [193, 212];
  const knee = ik(add(hip, -5.6, 0), foot, 45.8, 45.8, -1);
  const farKnee = ik(add(hip, 5.6, -1), farFoot, 45.5, 45.5, -1);
  const y = shoulder[1] - 3;
  const hand = [148, y],
    farHand = [209, y];
  const saeule = (x) => tube([x, 214], [x, 18], 13) + loecher([x, 34], [x, 194], 14);
  const fuehrung = (x) =>
    tube([x, 20], [x, 213], 5, steel) +
    box(x - 8, 137, 16, 13, 2, dark) +
    rastung([x, 144]) +
    box(x - 8, y - 10, 16, 20, 3, steel) +
    joint([x, y], 6);
  return (
    rahmen(65, 293) +
    tube([66, 213], [104, 17], 10) +
    tube([292, 214], [255, 17], 10) +
    saeule(101) +
    saeule(258) +
    tube([100, 17], [258, 17], 12) +
    fuehrung(119) +
    fuehrung(240) +
    tube([96, 17], [131, 17], 9) +
    tube([226, 17], [262, 17], 9) +
    joint([101, 17], 5) +
    joint([258, 17], 5) +
    reihe(2, (i) => {
      const h = 156 + i * 37;
      return (
        tube([62, h], [101, h], 6, steel) +
        plate([78, h], 15) +
        joint([78, h], 5) +
        tube([258, h], [298, h], 6, steel) +
        plate([282, h], 15) +
        joint([282, h], 5)
      );
    }) +
    tube([66, y], [292, y], 6, steel) +
    grip([137, y], [221, y], 6) +
    person({
      hip,
      shoulder,
      knee,
      foot,
      hand,
      farKnee,
      farFoot,
      farHand,
      elbow: [147, y + 30],
      farElbow: [211, y + 30],
      spread: 8,
      head: add(shoulder, lerp(5, 13, t), -22),
      scale: 1,
    }) +
    plate([95, y], 19) +
    plate([88, y], 19) +
    tube([65, y], [88, y], 5, steel) +
    plate([263, y], 19) +
    plate([270, y], 19) +
    tube([270, y], [293, y], 5, steel)
  );
}

export const szenen = {
  linear_leg_press: linearLegPress,
  seated_leg_curl: (t) => group(seatedLegCurl(t), "translate(25 0)"),
  glute_kickback: (t) => group(gluteKickback(t), "translate(10 0)"),
  glute_bridge_machine: gluteBridge,
  hip_adduction: (t) => group(hueftmaschine(t, true), "translate(-17 0)"),
  hip_abduction: (t) => group(hueftmaschine(t, false), "translate(-17 0)"),
  kneeling_curl: (t) => group(kneelingCurl(t), "translate(-8 0)"),
  calf_extension: (t) => group(calfExtension(t), "translate(19 0)"),
  smith_squat: smithSquat,
};
