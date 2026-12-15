import { add, mix, ik, line, box, person, steel } from "./zeichen.mjs";

function ausfallschritt(t) {
  const senken = Math.max(0, (t - 0.3) / 0.7);
  const hip = [219 - 40 * t, 122 + 44 * t],
    shoulder = add(hip, 7 * t, -63);
  const foot = [219, 216],
    farFoot = [213 - 88 * t, 215 - 13 * Math.sin(t * Math.PI * 0.75)];
  const knee = ik(add(hip, -3, 0), foot, 48, 48, -1);
  const farKnee = ik(add(hip, 3, 0), farFoot, 48, 48, -1);
  const hand = add(shoulder, 34, 8),
    elbow = ik(shoulder, hand, 31, 28);
  return person({
    hip,
    shoulder,
    hand,
    elbow,
    knee,
    foot,
    farFoot,
    farKnee,
    farShoe: 42 * senken,
    farHand: add(hand, 8, -2),
    farElbow: add(elbow, 13, -2),
  });
}

function seitlich(t) {
  const hip = [146 + 52 * t, 122 + 39 * t],
    shoulder = add(hip, 0, -62 + 7 * t);
  const foot = [130, 216],
    farFoot = [
      162 + 81 * Math.min(1, t * 1.35),
      216 - Math.max(0, 7 * Math.sin(t * 1.35 * Math.PI)),
    ];
  return person({
    hip,
    shoulder,
    foot,
    farFoot,
    face: 0,
    knee: mix(add(hip, -8, 0), foot, 0.5),
    farKnee: [farFoot[0] - 7 * (1 - t), 169],
    elbow: add(shoulder, -28, 25),
    hand: add(shoulder, -4, 7),
    farElbow: add(shoulder, 28, 25),
    farHand: add(shoulder, 4, 7),
  });
}

function wandsitz(t) {
  const hip = [162, 136 + 31 * t],
    shoulder = add(hip, 0, -65);
  const foot = [211, 216],
    knee = ik(hip, foot, 49, 49, -1);
  return (
    box(135, 22, 12, 204, 2, steel) +
    line([141, 28], [141, 219], "#e3e5ee", 4) +
    person({ hip, shoulder, knee, foot, elbow: add(shoulder, 35, 3), hand: add(shoulder, 66, 2) })
  );
}

function bergsteiger(t) {
  const hip = [153, 147],
    shoulder = [234, 124],
    foot = [63, 206];
  const weg = (u) => [97 * u, -43 * u];
  const nah = add(foot, ...weg(Math.max(0, Math.sin(2 * Math.PI * t))));
  const fern = add(foot, ...weg(Math.max(0, -Math.sin(2 * Math.PI * t))));
  return person({
    hip,
    shoulder,
    foot: nah,
    farFoot: fern,
    scale: 1.35,
    knee: ik(hip, nah, 54, 54, -1),
    farKnee: ik(hip, fern, 54, 54, -1),
    shoe: 45,
    farShoe: 45,
    tilt: 65,
    elbow: [229, 171],
    hand: [231, 217],
    farElbow: [248, 169],
    farHand: [251, 215],
  });
}
export const szenen = {
  reverse_lunge: ausfallschritt,
  side_lunge: seitlich,
  wall_sit: wandsitz,
  mountain_climbers: bergsteiger,
};
export const kreise = ["mountain_climbers"];
