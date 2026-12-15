import {
  add,
  mix,
  lerp,
  polar,
  ik,
  ink,
  blue,
  gold,
  steel,
  dark,
  line,
  path,
  box,
  circle,
  tube,
  pad,
  grip,
  joint,
  db,
  plate,
  group,
  person,
} from "./zeichen.mjs";

const beidseits = (f) => f(-1) + f(1);
// Vor der Streckung langsamer werden, damit die Ellbogen weich umkehren.
const tempo = (t) => t * t * (3 - 2 * t);
const fuss = (x, y = 221) => box(x - 12, y - 2, 24, 6, 2, dark);
const stopfen = (p) => circle(p, 3, gold, ink, 1.6);
const oval = (p, rx, ry, fill) =>
  `<ellipse cx="${p[0]}" cy="${p[1]}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${ink}" stroke-width="1.8"/>`;
const faust = (p) =>
  circle(p, 5.8, "#ffcc94", ink, 1.6) +
  line(add(p, -2, -2), add(p, -2, 1), "#9c5529", 1.3) +
  line(add(p, 1, -2), add(p, 1, 1), "#9c5529", 1.3);

// Offene Station mit drei Säulen. Die Aufnahme links wechselt mit dem Anbau.
function pwr(x) {
  return (
    tube([x + 7, 209], [x + 66, 209], 9) +
    tube([x + 66, 209], [x + 66, 35], 10) +
    tube([x + 66, 35], [x + 33, 26], 10) +
    tube([x + 8, 35], [x + 8, 209], 10) +
    tube([x + 8, 35], [x + 33, 26], 10) +
    tube([x + 8, 46], [x + 66, 46], 6) +
    tube([x + 8, 209], [x + 33, 218], 9) +
    tube([x + 66, 209], [x + 33, 218], 9) +
    tube([x + 33, 26], [x + 33, 218], 11) +
    joint([x + 33, 46], 4) +
    [0, 1, 2, 3, 4, 5, 6].map((i) => circle([x + 33, 79 + i * 16], 1.6, ink, "none")).join("") +
    fuss(x + 8, 212) +
    fuss(x + 66, 212) +
    fuss(x + 33)
  );
}

function seil(t) {
  const x = 181,
    oben = 46,
    weg = 78;
  // Je eine halbe Runde zieht die belastete Hand. Die andere greift frei nach.
  const hand = (phase) => {
    const u = 2 * (phase % 1);
    if (u <= 1) return [x, oben + weg * u];
    return [x - 19 * Math.sin(Math.PI * (u - 1)), oben + weg * (2 - u)];
  };
  const nah = hand(t),
    fern = hand(t + 0.5);
  const hub = 2 * t * weg;
  const laufrolle = (p, r) =>
    circle(p, r, dark) +
    [0, 120, 240].map((a) => line(p, polar(p, r - 3, a - 720 * t), steel, 2.4)).join("") +
    joint(p, r * 0.4);
  const flechtung = (x, dir) =>
    Array.from({ length: 26 }, (_, i) => {
      const y = 32 + 6 * i + ((hub * dir + 156) % 6);
      return line([x - 1.6, y - 1], [x + 1.6, y + 1], steel, 1.4);
    }).join("");
  const station =
    pwr(209) +
    tube([217, 188], [196, 188], 7) +
    tube([217, 31], [196, 31], 7) +
    tube([217, 134], [243, 134], 7, dark) +
    box(207, 122, 19, 24, 4, dark) +
    stopfen([216, 133]) +
    path("M181 31 A15 15 0 0 1 211 31 V188 A15 15 0 0 1 181 188 Z", "none", ink, 8) +
    line([181, 31], [181, 188], dark, 5) +
    line([211, 31], [211, 188], dark, 5) +
    flechtung(181, 1) +
    flechtung(211, -1) +
    laufrolle([196, 31], 13) +
    laufrolle([196, 188], 13);
  return (
    station +
    person({
      hip: [122, 134],
      shoulder: [142, 75],
      head: [145, 51],
      tilt: 5,
      knee: [121, 173],
      foot: [101, 215],
      farKnee: [155, 170],
      farFoot: [151, 213],
      hand: nah,
      elbow: ik([138, 75], nah, 35, 32, 1),
      farHand: fern,
      farElbow: ik([146, 74], fern, 35, 32, 1),
    })
  );
}

function schwenkpresse(t) {
  const achse = [249, 206],
    winkel = lerp(226, 239.8, tempo(t));
  const hand = polar(achse, 184, winkel),
    shoulder = [101, 80];
  // Hülse, Gewicht und Griff drehen starr um denselben Bodenpunkt.
  const stange = group(
    tube([0, 0], [190, 0], 4, steel) +
      grip([0, 0], [29, 0], 9) +
      joint([0, 0], 7) +
      tube([144, 0], [190, 0], 7, steel) +
      box(141, -7, 7, 14, 2, dark) +
      oval([151, 0], 6, 21, gold) +
      oval([157, 0], 6, 21, gold) +
      tube([158, 0], [190, 0], 7, steel) +
      grip([173, 0], [190, 0], 8),
    `translate(${achse.join(" ")}) rotate(${winkel})`,
  );
  return (
    pwr(249) +
    tube([231, 218], [280, 218], 8) +
    tube(achse, [249, 217], 11, dark) +
    stange +
    joint(achse, 7) +
    path("M241 202 L238 213 L254 213", "none", gold, 3) +
    person({
      hip: [88, 136],
      shoulder,
      head: [100, 56],
      tilt: -9,
      knee: [83, 173],
      foot: [56, 215],
      farKnee: [125, 168],
      farFoot: [123, 213],
      hand,
      elbow: ik(add(shoulder, -4, 0), hand, 35, 33, 1),
      farElbow: [119, 109],
      farHand: [102, 131],
    })
  );
}

function sitz(y) {
  return (
    tube([127, 217], [233, 217], 9) +
    fuss(127) +
    fuss(233) +
    tube([180, 217], [180, y - 62], 11) +
    tube([180, y + 19], [180, y + 37], 7, steel) +
    box(155, y - 77, 50, 65, 10, blue) +
    line([159, y - 65], [159, y - 23], "#8196ff", 2) +
    box(148, y + 7, 64, 16, 6, blue) +
    stopfen([180, y + 44])
  );
}

function sitzend(y, hand) {
  const shoulder = [180, y - 63],
    farHand = [360 - hand[0], hand[1]];
  return person({
    face: 0,
    scale: 1.04,
    hip: [180, y],
    shoulder,
    knee: [149, y + 25],
    foot: [145, 215],
    farKnee: [211, y + 25],
    farFoot: [215, 215],
    hand,
    elbow: ik(add(shoulder, -18, 0), hand, 33.5, 31.7, -1),
    farHand,
    farElbow: ik(add(shoulder, 18, -1), farHand, 33, 31.3, 1),
  });
}

function sitzpresse(t) {
  const hub = tempo(t),
    x = lerp(52, 21, hub ** 3),
    y = lerp(73, 17, hub);
  const hantel = (s) => {
    const m = 180 + s * x;
    return (
      tube([m - 18, y], [m + 18, y], 4, steel) +
      beidseits(
        (d) =>
          box(m + 11 * d - 3.5, y - 9, 7, 18, 2, gold) +
          line([m + 7 * d, y - 3], [m + 7 * d, y + 3], ink, 1.3),
      )
    );
  };
  return sitz(145) + beidseits(hantel) + sitzend(145, [180 - x, y]);
}

function schulterbank(t) {
  const y = lerp(87, 27, tempo(t));
  const gestell = (s) => {
    const a = 180 + s * 86,
      b = 180 + s * 112;
    return (
      tube([a, 210], [a, 23], 11) +
      tube([a, 210], [b, 218], 10) +
      box(a - 7, 18, 14, 6, 2, dark) +
      box(a - 6, 32, 12, 70, 2, steel) +
      [41, 58, 75, 92].map((h) => tube([a, h], [a - s * 7, h], 3, dark)).join("") +
      tube([a, 135], [b, 147], 8) +
      tube([b, 91], [b, 188], 10) +
      tube([b, 188], [b + s * 7, 218], 10) +
      fuss(b + s * 7) +
      grip([a, 131], [b, 143], 4) +
      joint([b, 147], 5)
    );
  };
  const scheibe = (s) => {
    const x = 180 + 99 * s;
    return (
      box(x - 6, y - 19, 12, 38, 3, gold) +
      oval([x - 4 * s, y], 5, 19, gold) +
      line([x - 3 * s, y], [x - 11 * s, y], ink, 6) +
      line([x - 3 * s, y], [x - 11 * s, y], steel, 3) +
      box(x + 9 * s - 3, y - 6, 6, 12, 1, dark)
    );
  };
  return (
    tube([94, 210], [266, 210], 9) +
    tube([94, 135], [266, 135], 8) +
    beidseits(gestell) +
    sitz(150) +
    sitzend(150, [138, y]) +
    tube([54, y], [306, y], 4, steel) +
    beidseits(scheibe) +
    beidseits((s) => faust([180 + s * 42, y]))
  );
}

function negativbank(t) {
  const mitte = add(mix([121, 56], [149, 105], t), 5 * Math.sin(Math.PI * t), 0);
  const hand = add(mitte, -19, 3),
    farHand = add(mitte, 19, -3);
  const bank =
    tube([46, 212], [270, 212], 10) +
    tube([79, 212], [79, 165], 10) +
    tube([240, 212], [229, 109], 11) +
    tube([229, 109], [254, 91], 9) +
    tube([78, 166], [229, 114], 9) +
    pad([77, 157], [162, 128], 13) +
    pad([175, 124], [221, 108], 13) +
    joint([166, 134], 5) +
    fuss(46, 218) +
    fuss(239, 218) +
    fuss(270, 218);
  const halter = (x, y) =>
    tube([x - 8, 216], [x, y + 90], 9) +
    tube([x, y + 90], [x, y], 9) +
    tube([x, y + 90], [x + 35, 198], 8) +
    grip([x, y + 21], [x + 12, y + 21], 4) +
    grip([x + 12, y + 21], [x + 12, y + 16], 4) +
    box(x - 6, y - 4, 12, 5, 2, dark) +
    fuss(x - 8);
  const rolle = (p, r) => circle(p, r, blue) + joint(p, r * 0.45);
  const projektion = `translate(${mitte.join(" ")}) rotate(-9)`;
  const hinten = group(tube([19, 0], [105, 0], 5, steel) + plate([88, 0], 16), projektion);
  const vorne = group(
    tube([-88, 0], [19, 0], 5, steel) + plate([-88, 0], 18) + tube([-105, 0], [-88, 0], 5, steel),
    projektion,
  );
  return (
    halter(90, 31) +
    bank +
    rolle([237, 81], 11) +
    hinten +
    person({
      hip: [192, 105],
      shoulder: [121, 130],
      tilt: -109,
      scale: 1.15,
      spread: 7,
      knee: [231, 66],
      foot: [266, 109],
      shoe: -46,
      farKnee: [242, 63],
      farFoot: [277, 105],
      // In der Seitenansicht verkürzt sich der Oberarm beim Absenken.
      hand,
      farHand,
      elbow: add(hand, 6 * (1 - t), 36),
      farElbow: add(farHand, -5, 36 - 19 * t * t),
    }) +
    halter(38, 43) +
    tube([231, 114], [269, 91], 8) +
    rolle([269, 91], 11) +
    stopfen([232, 114]) +
    vorne +
    faust(hand) +
    faust(farHand)
  );
}

function curl(t) {
  const elbow = [183, 119],
    hand = polar(elbow, 41, lerp(36, -87, t));
  const ablage = (x, y) =>
    tube([x - 14, 214], [x, 185], 9) +
    tube([x, 185], [x, y], 9) +
    tube([x - 16, y], [x + 41, y], 10) +
    grip([x - 12, y - 5], [x + 36, y - 5], 4) +
    grip([x + 41, y], [x + 41, y - 10], 4) +
    joint([x, y], 5);
  const bank =
    tube([87, 217], [272, 217], 10) +
    fuss(87) +
    fuss(272) +
    tube([124, 216], [124, 162], 10) +
    tube([124, 175], [143, 143], 8) +
    pad([97, 178], [147, 178], 13) +
    ablage(246, 148) +
    tube([144, 212], [144, 98], 10) +
    tube([144, 104], [174, 139], 9) +
    pad([142, 92], [174, 130], 16) +
    joint([144, 155], 5);
  return (
    bank +
    person({
      hip: [124, 157],
      shoulder: [158, 84],
      head: [170, 57],
      tilt: 19,
      scale: 1.25,
      knee: [179, 158],
      foot: [166, 213],
      farKnee: [195, 152],
      farFoot: [203, 211],
      hand,
      elbow,
      farElbow: [150, 124],
      farHand: [177, 150],
    }) +
    ablage(262, 161) +
    db(hand, 13)
  );
}

function schulterblatt(t) {
  // Die Hände bleiben am Bügel, der Rumpf bewegt sich zwischen langen Armen.
  const hub = 8 * t,
    hand = [140, 19],
    farHand = [220, 19];
  const holm = (s) => {
    const x = 180 + s * 71;
    return (
      tube([x + s * 14, 218], [x, 182], 10) +
      fuss(x + s * 14) +
      tube([x, 182], [x, 74], 10) +
      tube([x, 74], [x - s * 12, 19], 10) +
      joint([x, 73], 5) +
      tube([x, 114], [x - s * 21, 114], 9) +
      pad([x - s * 19, 106], [x - 3 * s, 106], 9) +
      grip([x - s * 21, 114], [x - s * 21, 95], 5) +
      tube([x, 181], [x - s * 10, 163], 6) +
      grip([x - s * 10, 163], [x - s * 23, 163], 5)
    );
  };
  return (
    tube([109, 183], [251, 183], 8) +
    tube([109, 92], [251, 92], 8) +
    box(157, 78, 46, 54, 9, blue) +
    beidseits(holm) +
    tube([121, 19], [239, 19], 7) +
    beidseits((s) => grip([180 + 28 * s, 19], [180 + 55 * s, 19], 6)) +
    person({
      face: 0,
      scale: 0.9,
      shoulder: [180, 77 - hub],
      hip: [180, 129 - hub],
      head: [180, 61 - hub],
      armOffsetY: hub - 4,
      knee: [170, 164 - hub],
      farKnee: [190, 164 - hub],
      foot: [171, 199 - hub],
      farFoot: [189, 199 - hub],
      shoe: -25,
      farShoe: 25,
      hand,
      farHand,
      elbow: mix([162, 73], hand, 0.53),
      farElbow: mix([198, 72], farHand, 0.53),
    })
  );
}

export const kreise = ["rope_pull"];
export const szenen = {
  rope_pull: seil,
  pivot_press: schwenkpresse,
  utility_press: sitzpresse,
  decline_bar: negativbank,
  military_seated: schulterbank,
  preacher_curl: curl,
  scap_pullup: schulterblatt,
};
