import { even, handsTo, jointAt, keys, off, P, reachAll, type PoseInput } from "../build";
import type { Placement } from "../ik";
import { FLOOR_Y } from "../skeleton";
import type { Family, Pose } from "../types";
import { FRONT_RACK, side, STAND } from "./lower";

/** Presses, rows, pull-ups, arm and shoulder work. */

// Lying on a bench, head to the left.
type Bench = Placement & { foot: { x: number; y: number } };
const FLAT: Bench = { view: "side", anchor: "hip", at: { x: 98, y: 89 }, foot: { x: 122, y: FLOOR_Y } };
const INCLINE: Bench = { view: "side", anchor: "hip", at: { x: 90, y: 90 }, foot: { x: 118, y: FLOOR_Y } };
const DECLINE: Bench = { view: "side", anchor: "hip", at: { x: 92, y: 76 }, foot: { x: 116, y: 92 } };
const benchScene = (b: "flat" | "incline" | "decline"): Family["scene"] =>
  b === "flat"
    ? [{ kind: "bench", x: 40, y: 93, w: 64 }]
    : b === "incline"
      ? [{ kind: "bench", x: 94, y: 94, w: 34, angle: 145 }, { kind: "seat", x: 86, y: 95, w: 14 }]
      : [{ kind: "bench", x: 96, y: 80, w: 50, angle: 165 }, { kind: "pad", at: "kneeN", r: 2.6 }];

/** Lying pose with the feet planted and both hands placed relative to the shoulder. */
function lying(b: Bench, lean: number, hand: { dx: number; dy: number } | null, extra: PoseInput = {}): Pose {
  let p = P({ lean, neck: 0, ...extra });
  p = reachAll(p, b, { legN: b.foot, legF: b.foot });
  if (hand) p = handsTo(p, b, off(jointAt(p, b, "shoulder"), hand.dx, hand.dy));
  return p;
}

const pressCues = (angle: string) => [
  `Lie on the ${angle} bench with feet planted and shoulder blades pulled back and down.`,
  "Lower the weight to your lower chest with elbows about 45 degrees from your sides.",
  "Keep wrists stacked over elbows and press back up over your shoulders.",
  "Keep your glutes on the bench throughout.",
];

function benchPress(id: string, b: Bench, kind: "flat" | "incline" | "decline", lean: number, up: { dx: number; dy: number }, down: { dx: number; dy: number }, cues: string[]): Family {
  return {
    id,
    movement: "lowers the weight to the chest and presses it back up",
    view: b.view,
    anchor: b.anchor,
    at: b.at,
    duration: 2600,
    keyframes: keys([0, lying(b, lean, up)], [0.45, lying(b, lean, down)], [0.55, lying(b, lean, down)]),
    scene: benchScene(kind),
    hold: "hands",
    cues,
  };
}
const benchFlat = benchPress("bench_press", FLAT, "flat", -90, { dx: 1, dy: -26 }, { dx: 5, dy: -6 }, pressCues("flat"));
const benchIncline = benchPress("incline_press", INCLINE, "incline", -55, { dx: 6, dy: -25 }, { dx: 5, dy: -7 }, pressCues("incline"));
const benchDecline = benchPress("decline_press", DECLINE, "decline", -105, { dx: -2, dy: -26 }, { dx: 5, dy: -5 }, pressCues("decline"));

const FLOOR_PRESS: Bench = { view: "side", anchor: "hip", at: { x: 96, y: 108 }, foot: { x: 116, y: FLOOR_Y } };
const floorPress: Family = {
  ...benchPress("floor_press", FLOOR_PRESS, "flat", -90, { dx: 1, dy: -26 }, { dx: 3, dy: -10 }, [
    "Lie on the floor with knees bent and feet flat.",
    "Lower until your upper arms rest on the floor, elbows tucked a little.",
    "Pause, then press straight up over your shoulders.",
  ]),
  scene: [{ kind: "mat", x: 40, w: 90 }],
};

const skullCrusher: Family = {
  id: "skull_crusher",
  view: "side",
  movement: "lies on a bench and bends the elbows to lower the weight toward the head, then straightens",
  anchor: FLAT.anchor,
  at: FLAT.at,
  duration: 2400,
  keyframes: keys(
    [0, lying(FLAT, -90, null, { sh: 98, el: 0 })],
    [0.45, lying(FLAT, -90, null, { sh: 105, el: 115 })],
    [0.55, lying(FLAT, -90, null, { sh: 105, el: 115 })],
  ),
  scene: benchScene("flat"),
  hold: "hands",
  cues: [
    "Start with the weight over your shoulders, arms slightly angled back.",
    "Bend only at the elbows to lower it toward the top of your head.",
    "Keep your upper arms still and straighten fully.",
  ],
};

const pullover: Family = {
  id: "pullover",
  view: "side",
  movement: "lies on a bench and lowers the weight in an arc behind the head with long arms, then brings it back over the chest",
  anchor: FLAT.anchor,
  at: FLAT.at,
  duration: 2800,
  keyframes: keys([0, lying(FLAT, -90, null, { sh: 92, el: 15 })], [0.45, lying(FLAT, -90, null, { sh: 170, el: 20 })], [0.55, lying(FLAT, -90, null, { sh: 170, el: 20 })]),
  scene: benchScene("flat"),
  hold: "between",
  cues: [
    "Hold one weight with both hands over your chest, elbows softly bent.",
    "Lower it behind your head until you feel a stretch through the lats and chest.",
    "Keep your ribs down and pull it back over your chest.",
  ],
};

// Push-ups: toes planted, hands under the shoulders.
const PU: Placement = { view: "side", anchor: "toes", at: { x: 34, y: FLOOR_Y } };
function plankPose(lean: number, handY: number, extra: PoseInput = {}, w: Placement = PU, handDx = 2): Pose {
  const base = P({ lean, hip: 0, kn: 0, ft: 80, neck: -5, ...extra });
  const s = jointAt(base, w, "shoulder");
  return handsTo(base, w, { x: s.x + handDx, y: handY });
}
const pushCues = [
  "Hands just wider than your shoulders, body in one straight line from head to heels.",
  "Lower your chest toward the floor with elbows angled back, not flared out.",
  "Keep your core and glutes tight so your hips don't sag.",
  "Press the floor away to straighten your arms.",
];
const pushUp: Family = {
  id: "push_up",
  movement: "lowers the chest toward the floor in a straight plank and pushes back up",
  view: "side",
  anchor: PU.anchor,
  at: PU.at,
  duration: 2400,
  keyframes: keys([0, plankPose(66, FLOOR_Y - 4)], [0.45, plankPose(82, FLOOR_Y - 4)], [0.55, plankPose(82, FLOOR_Y - 4)]),
  hold: "none",
  cues: pushCues,
};

const INC: Placement = { view: "side", anchor: "toes", at: { x: 30, y: FLOOR_Y } };
const pushUpIncline: Family = {
  ...pushUp,
  id: "push_up_incline",
  movement: "lowers the chest toward a raised surface and pushes back up",
  anchor: INC.anchor,
  at: INC.at,
  keyframes: keys([0, plankPose(56, 88, {}, INC)], [0.45, plankPose(64, 88, {}, INC)], [0.55, plankPose(64, 88, {}, INC)]),
  scene: [{ kind: "box", x: 92, y: 88, w: 30, h: 24 }],
};

const DEC: Placement = { view: "side", anchor: "toes", at: { x: 30, y: 94 } };
const pushUpDecline: Family = {
  ...pushUp,
  id: "push_up_decline",
  movement: "with feet raised, lowers the chest to the floor and pushes back up",
  anchor: DEC.anchor,
  at: DEC.at,
  keyframes: keys([0, plankPose(78, FLOOR_Y - 2, {}, DEC)], [0.45, plankPose(94, FLOOR_Y - 2, {}, DEC)], [0.55, plankPose(94, FLOOR_Y - 2, {}, DEC)]),
  scene: [{ kind: "box", x: 14, y: 94, w: 26, h: 18 }],
};

const KN: Placement = { view: "side", anchor: "knee", at: { x: 52, y: FLOOR_Y - 2 }, feet: "relative" };
const pushUpKnee: Family = {
  ...pushUp,
  id: "push_up_knee",
  movement: "from the knees, lowers the chest toward the floor and pushes back up",
  anchor: KN.anchor,
  at: KN.at,
  feet: "relative",
  keyframes: keys(
    [0, plankPose(64, FLOOR_Y - 2, { kn: 80, ft: 30 }, KN)],
    [0.45, plankPose(80, FLOOR_Y - 2, { kn: 95, ft: 30 }, KN)],
    [0.55, plankPose(80, FLOOR_Y - 2, { kn: 95, ft: 30 }, KN)],
  ),
};

const plankRow: Family = {
  id: "plank_row",
  movement: "holds a high plank and rows one weight up to the ribs, then lowers it",
  view: "side",
  anchor: PU.anchor,
  at: PU.at,
  duration: 2400,
  keyframes: keys(
    [0, plankPose(66, FLOOR_Y - 4)],
    [0.45, { ...plankPose(66, FLOOR_Y - 4), shN: -40, elN: 100 }],
    [0.55, { ...plankPose(66, FLOOR_Y - 4), shN: -40, elN: 100 }],
  ),
  hold: "hands",
  cues: [
    "Hold a strong plank with feet a little wider for balance.",
    "Row one weight to your ribs without letting the hips twist.",
    "Place it down softly and alternate sides.",
  ],
};

const DIP: Placement = { view: "side", anchor: "wrist", at: { x: 84, y: 66 }, feet: "relative" };
const dip: Family = {
  id: "dip",
  movement: "supports the body on parallel bars and lowers by bending the elbows, then presses up",
  view: "side",
  anchor: DIP.anchor,
  at: DIP.at,
  feet: "relative",
  duration: 2600,
  keyframes: keys(
    [0, P({ lean: 10, sh: 10, el: 0, hip: 15, kn: 70 })],
    [0.45, P({ lean: 22, sh: -50, el: 78, hip: 25, kn: 70 })],
    [0.55, P({ lean: 22, sh: -50, el: 78, hip: 25, kn: 70 })],
  ),
  scene: [{ kind: "parallettes", x: 84, y: 66 }],
  machine: [{ kind: "pad", at: "kneeN", r: 3 }],
  hold: "none",
  cues: [
    "Start with straight arms and shoulders pulled down away from the ears.",
    "Lean forward slightly and lower until your upper arms are about level with the bars.",
    "Keep elbows pointing back, then press up to straight arms.",
  ],
};

const BD: Placement = { view: "side", anchor: "wrist", at: { x: 52, y: 92 }, feet: "relative" };
function benchDipPose(sh: number, el: number): Pose {
  const base = P({ lean: -5, sh, el, ft: -10 });
  return reachAll(base, BD, { legN: { x: 112, y: FLOOR_Y - 2 }, legF: { x: 112, y: FLOOR_Y - 2 } });
}
const benchDip: Family = {
  id: "bench_dip",
  movement: "with hands on a bench behind, lowers the hips by bending the elbows, then presses up",
  view: "side",
  anchor: BD.anchor,
  at: BD.at,
  feet: "relative",
  duration: 2400,
  keyframes: keys([0, benchDipPose(-15, 0)], [0.45, benchDipPose(-65, 80)], [0.55, benchDipPose(-65, 80)]),
  scene: [{ kind: "bench", x: 24, y: 94, w: 30 }],
  hold: "none",
  cues: [
    "Hands on the bench edge, fingers forward, hips close to the bench.",
    "Bend the elbows straight back to lower until they reach about a right angle.",
    "Keep shoulders down and press back up.",
  ],
};

// Seated presses and machines.
const SEAT: Placement = { view: "side", anchor: "hip", at: { x: 70, y: 92 }, feet: "relative" };
const seatUpright = { kind: "seat" as const, x: 56, y: 96, w: 22, back: { angle: 182, len: 30 } };
function seated(extra: PoseInput, hands?: { dx: number; dy: number }, w: Placement = SEAT): Pose {
  let p = P({ lean: -5, hip: 85, kn: 85, ...extra });
  if (hands) p = handsTo(p, w, off(jointAt(p, w, "shoulder"), hands.dx, hands.dy));
  return p;
}

const machinePress: Family = {
  id: "machine_press",
  movement: "sits upright and pushes the handles straight forward, then returns",
  view: "side",
  anchor: SEAT.anchor,
  at: SEAT.at,
  feet: "relative",
  duration: 2400,
  keyframes: keys([0, seated({}, { dx: 10, dy: 3 })], [0.45, seated({}, { dx: 26, dy: 3 })], [0.55, seated({}, { dx: 26, dy: 3 })]),
  scene: [seatUpright, { kind: "handleAt", at: "handN" }],
  hold: "none",
  cues: [
    "Set the seat so the handles line up with your mid-chest.",
    "Keep your back on the pad and shoulder blades set.",
    "Press until the arms are straight, then return slowly until you feel a chest stretch.",
  ],
};

const machinePressIncline: Family = {
  ...machinePress,
  id: "machine_press_incline",
  movement: "sits back and presses the handles up and forward, then returns",
  keyframes: keys([0, seated({ lean: -20 }, { dx: 10, dy: -2 })], [0.45, seated({ lean: -20 }, { dx: 20, dy: -18 })], [0.55, seated({ lean: -20 }, { dx: 20, dy: -18 })]),
  scene: [{ ...seatUpright, back: { angle: 200, len: 30 } }, { kind: "handleAt", at: "handN" }],
};

const ohpCues = [
  "Squeeze your glutes and brace so your lower back doesn't arch.",
  "Start with the weight at your shoulders, forearms vertical.",
  "Press straight up, moving your head back slightly to let it pass, then under the weight at the top.",
  "Lower under control to the shoulders.",
];
const PRESS_START = { sh: 50, el: 140 };
const PRESS_TOP = { sh: 175, el: 5 };
const overheadPress: Family = side({
  id: "overhead_press",
  movement: "presses the weight from the shoulders to straight overhead, then lowers",
  anchor: "toes",
  at: STAND,
  duration: 2600,
  keyframes: keys([0, P(PRESS_START)], [0.45, P(PRESS_TOP)], [0.55, P(PRESS_TOP)]),
  hold: "hands",
  cues: ohpCues,
});

const pushPress: Family = side({
  id: "push_press",
  movement: "dips the knees, drives up and uses that push to press the weight overhead",
  anchor: "toes",
  at: STAND,
  duration: 2400,
  keyframes: keys([0, P(PRESS_START)], [0.2, P({ ...PRESS_START, hip: 20, kn: 30, lean: 3 })], [0.4, P({ ...PRESS_TOP, ft: 10 })], [0.6, P(PRESS_TOP)]),
  hold: "hands",
  cues: [
    "Dip straight down a few inches with your torso upright.",
    "Drive hard through the legs and push the weight up off your shoulders.",
    "Finish with straight arms overhead, then lower to the shoulders.",
  ],
});

const seatedPress: Family = {
  id: "seated_press",
  movement: "sits upright and presses the weight from the shoulders to overhead, then lowers",
  view: "side",
  anchor: SEAT.anchor,
  at: SEAT.at,
  feet: "relative",
  duration: 2600,
  keyframes: keys([0, seated(PRESS_START)], [0.45, seated(PRESS_TOP)], [0.55, seated(PRESS_TOP)]),
  scene: [seatUpright],
  machine: [{ kind: "handleAt", at: "handN" }],
  hold: "hands",
  cues: [
    "Sit tall with your back against the pad and feet planted.",
    "Start with the weight at shoulder height, elbows slightly in front of your body.",
    "Press up until the arms are straight without arching, then lower slowly.",
  ],
};

const arnoldPress: Family = {
  ...seatedPress,
  id: "arnold_press",
  movement: "starts with the weights in front of the shoulders, then turns the palms out while pressing overhead",
  keyframes: keys([0, seated({ sh: 80, el: 150 })], [0.25, seated({ sh: 60, el: 130 })], [0.5, seated(PRESS_TOP)], [0.6, seated(PRESS_TOP)]),
  cues: [
    "Start with the weights in front of your shoulders, palms facing you.",
    "As you press, open the elbows out and turn the palms forward.",
    "Reverse the turn on the way down.",
  ],
};

const landmine: Family = side({
  id: "landmine_press",
  movement: "presses the end of the angled bar up and forward from the shoulder, then lowers",
  anchor: "toes",
  at: { x: 70, y: FLOOR_Y },
  duration: 2400,
  keyframes: keys([0, P({ lean: 8, sh: 40, el: 140, hipF: -10, knF: 10, ftF: 30 })], [0.45, P({ lean: 12, sh: 130, el: 5, hipF: -10, knF: 10, ftF: 30 })], [0.55, P({ lean: 12, sh: 130, el: 5, hipF: -10, knF: 10, ftF: 30 })]),
  scene: [{ kind: "rope", at: "handN", to: { x: 150, y: FLOOR_Y - 2 }, w: 3 }],
  hold: "none",
  cues: [
    "Hold the end of the bar at your shoulder in a staggered stance.",
    "Lean in slightly and press up and forward until the arm is straight.",
    "Keep your ribs down; lower back to the shoulder.",
  ],
});

const PIKE: Placement = { view: "side", anchor: "toes", at: { x: 46, y: FLOOR_Y } };
const pikeHand = { x: 92, y: FLOOR_Y - 4 };
const pikePushUp: Family = {
  id: "pike_push_up",
  movement: "in an upside-down V, bends the elbows to lower the head toward the floor, then presses up",
  view: "side",
  anchor: PIKE.anchor,
  at: PIKE.at,
  duration: 2400,
  keyframes: keys(
    [0, handsTo(P({ lean: 140, hip: 105, kn: 0, ft: 40, neck: 10 }), PIKE, pikeHand)],
    [0.45, handsTo(P({ lean: 146, hip: 116, kn: 0, ft: 40, neck: 10 }), PIKE, pikeHand)],
    [0.55, handsTo(P({ lean: 146, hip: 116, kn: 0, ft: 40, neck: 10 }), PIKE, pikeHand)],
  ),
  hold: "none",
  cues: [
    "Walk your feet in so your hips are high, like an upside-down V.",
    "Bend the elbows to bring the top of your head toward the floor just in front of your hands.",
    "Press back up, keeping the hips stacked high.",
  ],
};

const handstandPushUp: Family = {
  id: "handstand_push_up",
  view: "side",
  movement: "upside down against a wall, lowers the head toward the floor and presses back up",
  anchor: "wrist",
  at: { x: 84, y: FLOOR_Y - 2 },
  feet: "relative",
  duration: 2600,
  keyframes: keys([0, P({ lean: 180, sh: 178, el: 0, hip: 0, kn: 0, neck: -10 })], [0.45, P({ lean: 176, sh: 125, el: 105, hip: 0, kn: 0, neck: -10 })], [0.55, P({ lean: 176, sh: 125, el: 105, hip: 0, kn: 0, neck: -10 })]),
  scene: [{ kind: "wall", x: 68 }],
  hold: "none",
  cues: [
    "Kick up to a handstand with your heels resting on the wall.",
    "Lower slowly until your head lightly touches the floor or a pad.",
    "Keep your body tight and press back to straight arms.",
  ],
};

// Rows.
const rowCues = [
  "Hinge forward with a neutral back and soft knees.",
  "Pull the weight toward your lower ribs, leading with the elbows.",
  "Squeeze your shoulder blades together, then lower with control.",
];
const ROW_BASE = { lean: 55, hip: 75, kn: 25 };
const row: Family = side({
  id: "row",
  movement: "hinges forward and pulls the weight to the lower ribs, then lowers",
  anchor: "toes",
  at: STAND,
  duration: 2400,
  keyframes: keys([0, P({ ...ROW_BASE, sh: 55, el: 0 })], [0.45, P({ ...ROW_BASE, sh: -5, el: 75 })], [0.55, P({ ...ROW_BASE, sh: -5, el: 75 })]),
  hold: "hands",
  cues: rowCues,
});

const ONE: Placement = { view: "side", anchor: "toes", at: { x: 60, y: FLOOR_Y } };
function oneArmRow(sh: number, el: number): Pose {
  const base = P({ lean: 80, hipN: 70, knN: 15, hipF: 85, knF: 90, ftF: 125, sh, el });
  return reachAll(base, ONE, { armF: { x: 108, y: 86 } });
}
const rowOneArm: Family = {
  id: "row_one_arm",
  view: "side",
  movement: "braced on a bench, pulls one weight up to the hip, then lowers",
  anchor: ONE.anchor,
  at: ONE.at,
  duration: 2400,
  keyframes: keys([0, oneArmRow(80, 0)], [0.45, oneArmRow(20, 85)], [0.55, oneArmRow(20, 85)]),
  scene: [{ kind: "bench", x: 70, y: 88, w: 50 }],
  hold: "nearHand",
  cues: [
    "Support yourself with one hand and knee on the bench, back flat.",
    "Pull the weight toward your hip, keeping the elbow close.",
    "Lower until the arm is straight without twisting your torso.",
  ],
};

const SR: Placement = { view: "side", anchor: "hip", at: { x: 58, y: 94 }, feet: "relative" };
function seatedRowPose(lean: number, hand: { dx: number; dy: number }): Pose {
  let p = P({ lean, hip: 75 + lean, kn: 25, ft: -10 });
  p = handsTo(p, SR, off(jointAt(p, SR, "shoulder"), hand.dx, hand.dy));
  return p;
}
const seatedRow: Family = {
  id: "seated_row",
  movement: "sits tall and pulls the handle to the stomach, then lets the arms extend",
  view: "side",
  anchor: SR.anchor,
  at: SR.at,
  feet: "relative",
  duration: 2400,
  keyframes: keys([0, seatedRowPose(8, { dx: 26, dy: 5 })], [0.45, seatedRowPose(-5, { dx: 6, dy: 14 })], [0.55, seatedRowPose(-5, { dx: 6, dy: 14 })]),
  scene: [{ kind: "seat", x: 46, y: 98, w: 24 }, { kind: "box", x: 104, y: 92, w: 4, h: 20 }],
  cableFrom: { x: 140, y: 98 },
  hold: "hands",
  machine: [{ kind: "pad", at: "neck", r: 3.5 }, { kind: "handleAt", at: "handN" }],
  cues: [
    "Sit tall with a slight bend in the knees.",
    "Pull the handle to your stomach, squeezing your shoulder blades together.",
    "Let the arms straighten forward without rounding your back.",
  ],
};

const CS: Placement = { view: "side", anchor: "toes", at: { x: 46, y: FLOOR_Y } };
const chestSupported: Family = side({
  id: "chest_supported_row",
  movement: "lies chest-down on an incline bench and rows the weights up, then lowers",
  anchor: CS.anchor,
  at: CS.at,
  duration: 2400,
  keyframes: keys([0, P({ lean: 50, hip: 50, kn: 20, ft: 30, sh: 50, el: 0 })], [0.45, P({ lean: 50, hip: 50, kn: 20, ft: 30, sh: -15, el: 85 })], [0.55, P({ lean: 50, hip: 50, kn: 20, ft: 30, sh: -15, el: 85 })]),
  scene: [{ kind: "bench", x: 50, y: 79, w: 28, angle: 40 }],
  machine: [{ kind: "handleAt", at: "handN" }],
  hold: "hands",
  cues: [
    "Chest on the pad, feet braced, neck long.",
    "Pull the elbows back and up until they pass your torso.",
    "Pause, then lower until your arms are straight.",
  ],
});

const sealRow: Family = {
  id: "seal_row",
  view: "side",
  movement: "lies face down on a high bench and rows the bar up to the bench, then lowers",
  anchor: "hip",
  at: { x: 54, y: 66 },
  feet: "relative",
  duration: 2400,
  keyframes: keys([0, P({ lean: 90, hip: 0, kn: 0, ft: 30, sh: 90, el: 0 })], [0.45, P({ lean: 90, hip: 0, kn: 0, ft: 30, sh: 15, el: 95 })], [0.55, P({ lean: 90, hip: 0, kn: 0, ft: 30, sh: 15, el: 95 })]),
  scene: [{ kind: "bench", x: 14, y: 70, w: 80 }],
  hold: "hands",
  cues: [
    "Lie flat with your chest on the end of a high bench.",
    "Row until the weight touches the underside of the bench.",
    "Lower fully between reps without bouncing.",
  ],
};

const IR: Placement = { view: "side", anchor: "ankle", at: { x: 130, y: 108 }, feet: "relative" };
const irBar = { x: 72, y: 70 };
const invertedRow: Family = {
  id: "inverted_row",
  movement: "hangs under a bar with the body straight and pulls the chest up to it, then lowers",
  view: "side",
  anchor: IR.anchor,
  at: IR.at,
  feet: "relative",
  duration: 2400,
  keyframes: keys(
    [0, handsTo(P({ lean: -76, hip: 0, kn: 0, ft: 0 }), IR, irBar)],
    [0.45, handsTo(P({ lean: -64, hip: 0, kn: 0, ft: 0 }), IR, irBar)],
    [0.55, handsTo(P({ lean: -64, hip: 0, kn: 0, ft: 0 }), IR, irBar)],
  ),
  scene: [{ kind: "bar", x: irBar.x, y: irBar.y - 1.5 }],
  hold: "none",
  cues: [
    "Hang under a bar with heels on the floor and body straight.",
    "Pull your chest to the bar, squeezing the shoulder blades.",
    "Lower to straight arms, keeping the hips up.",
  ],
};

const PD: Placement = { view: "side", anchor: "hip", at: { x: 66, y: 90 }, feet: "relative" };
function pulldownPose(hand: { dx: number; dy: number }, lean = -12): Pose {
  const p = P({ lean, hip: 85, kn: 85 });
  return handsTo(p, PD, off(jointAt(p, PD, "shoulder"), hand.dx, hand.dy));
}
const pulldown: Family = {
  id: "pulldown",
  movement: "sits under the pulley and pulls the bar down to the upper chest, then lets it rise",
  view: "side",
  anchor: PD.anchor,
  at: PD.at,
  feet: "relative",
  duration: 2400,
  keyframes: keys([0, pulldownPose({ dx: 4, dy: -26 })], [0.45, pulldownPose({ dx: 9, dy: 0 }, -18)], [0.55, pulldownPose({ dx: 9, dy: 0 }, -18)]),
  scene: [{ kind: "seat", x: 52, y: 94, w: 22 }, { kind: "pad", at: "kneeN", r: 3 }],
  cableFrom: { x: 74, y: 4 },
  hold: "hands",
  cues: [
    "Sit with your thighs snug under the pad.",
    "Lean back slightly and pull the bar to your upper chest, driving the elbows down.",
    "Let it rise until your arms are straight and you feel your lats stretch.",
  ],
};

const PULL: Placement = { view: "side", anchor: "wrist", at: { x: 84, y: 14 }, feet: "relative" };
const hangPose = P({ lean: -5, sh: 172, el: 3, hip: 10, kn: 35, ft: 10 });
const topPose = P({ lean: -12, sh: 15, el: 145, hip: 15, kn: 40, ft: 10 });
const pullCues = [
  "Hang from the bar with straight arms and shoulders pulled down.",
  "Pull your elbows down toward your ribs until your chin clears the bar.",
  "Lower all the way to straight arms with control; no swinging.",
];
const pullUp: Family = {
  id: "pull_up",
  movement: "hangs from a bar and pulls the chin over it, then lowers",
  view: "side",
  anchor: PULL.anchor,
  at: PULL.at,
  feet: "relative",
  duration: 2600,
  keyframes: keys([0, hangPose], [0.45, topPose], [0.55, topPose]),
  scene: [{ kind: "bar", x: 84, y: 12.5 }],
  machine: [{ kind: "pad", at: "kneeN", r: 3 }],
  hold: "none",
  cues: pullCues,
};
const pullUpNegative: Family = {
  ...pullUp,
  id: "pull_up_negative",
  movement: "starts with the chin over the bar and lowers as slowly as possible",
  duration: 4000,
  keyframes: keys([0, topPose], [0.15, topPose], [0.85, hangPose]),
  cues: [
    "Jump or step up so your chin is over the bar.",
    "Lower yourself as slowly as you can to straight arms.",
    "Step back up and repeat; keep shoulders pulled down.",
  ],
};

const straightArmPulldown: Family = side({
  id: "straight_arm_pulldown",
  movement: "hinges slightly and sweeps straight arms from overhead down to the thighs",
  anchor: "toes",
  at: { x: 70, y: FLOOR_Y },
  duration: 2400,
  keyframes: keys([0, P({ lean: 30, hip: 30, kn: 12, sh: 175, el: 8 })], [0.45, P({ lean: 30, hip: 30, kn: 12, sh: 35, el: 8 })], [0.55, P({ lean: 30, hip: 30, kn: 12, sh: 35, el: 8 })]),
  cableFrom: { x: 136, y: 8 },
  hold: "hands",
  cues: [
    "Hinge forward a little with arms long and elbows soft.",
    "Sweep the bar down to your thighs using your lats, not your triceps.",
    "Let it rise slowly until you feel a stretch.",
  ],
});

// Arms.
const curlCues = [
  "Stand tall with elbows by your sides.",
  "Curl the weight up without swinging or letting the elbows drift forward much.",
  "Squeeze at the top and lower all the way down slowly.",
];
const curl: Family = side({
  id: "curl",
  movement: "bends the elbows to curl the weight up to the shoulders, then lowers",
  anchor: "toes",
  at: STAND,
  duration: 2200,
  keyframes: keys([0, P({ sh: 0, el: 8 })], [0.45, P({ sh: 8, el: 140 })], [0.55, P({ sh: 8, el: 140 })]),
  cableFrom: { x: 120, y: FLOOR_Y - 4 },
  hold: "hands",
  cues: curlCues,
});

const curlBehind: Family = {
  ...curl,
  id: "curl_behind",
  movement: "with the arm slightly behind the body, curls the handle forward and up, then lowers",
  keyframes: keys([0, P({ sh: -25, el: 8, lean: 5 })], [0.45, P({ sh: -20, el: 140, lean: 5 })], [0.55, P({ sh: -20, el: 140, lean: 5 })]),
  cableFrom: { x: 30, y: FLOOR_Y - 4 },
  cues: [
    "Face away from a low pulley so the arm starts slightly behind you.",
    "Keep the elbow back and curl up.",
    "Lower slowly to feel the stretch at the bottom.",
  ],
};

const preacher: Family = {
  id: "preacher_curl",
  view: "side",
  movement: "rests the upper arms on an angled pad and curls the weight up, then lowers",
  anchor: "hip",
  at: { x: 66, y: 92 },
  feet: "relative",
  duration: 2200,
  keyframes: keys([0, P({ lean: 8, hip: 90, kn: 85, sh: 55, el: 15 })], [0.45, P({ lean: 8, hip: 90, kn: 85, sh: 55, el: 130 })], [0.55, P({ lean: 8, hip: 90, kn: 85, sh: 55, el: 130 })]),
  scene: [{ kind: "seat", x: 52, y: 96, w: 22 }, { kind: "pad", at: "elbowN", r: 3.4 }],
  hold: "hands",
  cues: [
    "Set the pad so your armpits rest on its top edge.",
    "Curl up without lifting the elbows off the pad.",
    "Lower slowly to nearly straight arms.",
  ],
};

const spiderCurl: Family = side({
  id: "spider_curl",
  movement: "lies chest-down on an incline bench with the arms hanging and curls the weights up",
  anchor: CS.anchor,
  at: CS.at,
  duration: 2200,
  keyframes: keys([0, P({ lean: 50, hip: 50, kn: 20, ft: 30, sh: 50, el: 5 })], [0.45, P({ lean: 50, hip: 50, kn: 20, ft: 30, sh: 55, el: 135 })], [0.55, P({ lean: 50, hip: 50, kn: 20, ft: 30, sh: 55, el: 135 })]),
  scene: chestSupported.scene,
  hold: "hands",
  cues: [
    "Lie chest-down on an incline bench, arms hanging straight.",
    "Curl up keeping the upper arms vertical.",
    "Lower all the way down.",
  ],
});

const concentration: Family = {
  id: "concentration_curl",
  view: "side",
  movement: "sits leaning forward with the elbow braced on the thigh and curls the weight up",
  anchor: "hip",
  at: { x: 62, y: 87 },
  feet: "relative",
  duration: 2200,
  keyframes: keys([0, P({ lean: 40, hip: 110, kn: 100, shN: 42, elN: 5, shF: 60, elF: 60 })], [0.45, P({ lean: 40, hip: 110, kn: 100, shN: 42, elN: 135, shF: 60, elF: 60 })], [0.55, P({ lean: 40, hip: 110, kn: 100, shN: 42, elN: 135, shF: 60, elF: 60 })]),
  scene: [{ kind: "seat", x: 48, y: 96, w: 22 }],
  hold: "nearHand",
  cues: [
    "Sit and brace the back of your upper arm against your inner thigh.",
    "Curl the weight up toward your shoulder.",
    "Lower slowly to a straight arm.",
  ],
};

const inclineCurl: Family = {
  id: "incline_curl",
  view: "side",
  movement: "sits back on an incline bench with the arms hanging behind and curls the weights up",
  anchor: "hip",
  at: { x: 84, y: 92 },
  feet: "relative",
  duration: 2400,
  keyframes: keys([0, P({ lean: -40, hip: 50, kn: 80, sh: -40, el: 5 })], [0.45, P({ lean: -40, hip: 50, kn: 80, sh: -35, el: 135 })], [0.55, P({ lean: -40, hip: 50, kn: 80, sh: -35, el: 135 })]),
  scene: [{ kind: "bench", x: 86, y: 96, w: 34, angle: 140 }, { kind: "seat", x: 78, y: 97, w: 16 }],
  hold: "hands",
  cues: [
    "Sit back on a bench set to about 45 degrees with arms hanging straight down.",
    "Curl up without bringing the elbows forward.",
    "Lower fully to feel the stretch.",
  ],
};

const wristCurl: Family = {
  id: "wrist_curl",
  view: "side",
  movement: "rests the forearms on the thighs and curls the wrists up, then lowers",
  anchor: "hip",
  at: { x: 60, y: 92 },
  feet: "relative",
  duration: 1600,
  keyframes: even(P({ lean: 25, hip: 110, kn: 90, sh: 45, el: 70, wr: -45 }), P({ lean: 25, hip: 110, kn: 90, sh: 45, el: 70, wr: 60 })),
  scene: [{ kind: "seat", x: 46, y: 96, w: 22 }],
  hold: "hands",
  cues: [
    "Sit with forearms resting on your thighs, wrists just past the knees.",
    "Let the weight roll down toward the fingers, then curl the wrists up.",
    "Move only at the wrists.",
  ],
};

const pushdown: Family = side({
  id: "pushdown",
  movement: "keeps the elbows at the sides and straightens the arms to push the handle down",
  anchor: "toes",
  at: { x: 76, y: FLOOR_Y },
  duration: 2200,
  keyframes: keys([0, P({ lean: 10, hip: 10, kn: 8, sh: 10, el: 100 })], [0.45, P({ lean: 10, hip: 10, kn: 8, sh: 10, el: 3 })], [0.55, P({ lean: 10, hip: 10, kn: 8, sh: 10, el: 3 })]),
  cableFrom: { x: 96, y: 6 },
  hold: "hands",
  machine: [{ kind: "seat", x: 56, y: 92, w: 22 }],
  cues: [
    "Stand close to the pulley with a slight forward lean.",
    "Pin your elbows to your sides and push down until the arms are straight.",
    "Let the forearms come back up to about level, elbows still.",
  ],
});

const overheadExt: Family = side({
  id: "overhead_extension",
  movement: "holds the weight overhead and bends the elbows to lower it behind the head, then straightens",
  anchor: "toes",
  at: STAND,
  duration: 2400,
  keyframes: keys([0, P({ sh: 172, el: 5 })], [0.45, P({ sh: 172, el: 135 })], [0.55, P({ sh: 172, el: 135 })]),
  hold: "between",
  cues: [
    "Hold the weight overhead with elbows pointing up and close to your head.",
    "Lower it behind your head by bending only the elbows.",
    "Keep your ribs down and straighten fully.",
  ],
});

const overheadExtCable: Family = side({
  id: "overhead_extension_cable",
  movement: "faces away from the pulley, leans forward and straightens the arms overhead, then bends them",
  anchor: "toes",
  at: { x: 96, y: FLOOR_Y },
  duration: 2400,
  keyframes: keys([0, P({ lean: 25, hip: 25, kn: 10, hipF: -5, knF: 15, ftF: 30, sh: 175, el: 130 })], [0.45, P({ lean: 25, hip: 25, kn: 10, hipF: -5, knF: 15, ftF: 30, sh: 180, el: 5 })], [0.55, P({ lean: 25, hip: 25, kn: 10, hipF: -5, knF: 15, ftF: 30, sh: 180, el: 5 })]),
  cableFrom: { x: 20, y: 34 },
  hold: "hands",
  machine: [{ kind: "seat", x: 70, y: 92, w: 22 }],
  cues: [
    "Face away from the pulley in a split stance, leaning forward.",
    "Keep the elbows high and fixed, then straighten the arms forward and up.",
    "Let the hands come back behind the head slowly.",
  ],
});

const tricepsKickback: Family = side({
  id: "triceps_kickback",
  movement: "hinges forward with the upper arm by the side and straightens the elbow, then bends it",
  anchor: "toes",
  at: STAND,
  duration: 2200,
  keyframes: keys([0, P({ lean: 70, hip: 75, kn: 25, shN: -10, elN: 95, shF: 60, elF: 10 })], [0.45, P({ lean: 70, hip: 75, kn: 25, shN: -10, elN: 3, shF: 60, elF: 10 })], [0.55, P({ lean: 70, hip: 75, kn: 25, shN: -10, elN: 3, shF: 60, elF: 10 })]),
  hold: "nearHand",
  cues: [
    "Hinge forward with a neutral back and the upper arm level with your torso.",
    "Straighten the elbow until the arm is in one line.",
    "Keep the upper arm still as you lower.",
  ],
});

// Shoulders.
const frontRaise: Family = side({
  id: "front_raise",
  movement: "lifts straight arms forward to shoulder height, then lowers",
  anchor: "toes",
  at: STAND,
  duration: 2200,
  keyframes: keys([0, P({ sh: 5, el: 8 })], [0.45, P({ sh: 90, el: 8 })], [0.55, P({ sh: 90, el: 8 })]),
  cableFrom: { x: 64, y: FLOOR_Y - 4 },
  hold: "hands",
  cues: [
    "Stand tall with a slight bend in the elbows.",
    "Raise the weight forward to shoulder height without leaning back.",
    "Lower slowly.",
  ],
});

const FRONT_STAND = { x: 74, y: FLOOR_Y - 1 };
const front = (f: Omit<Family, "view">): Family => ({ view: "front", ...f });
const lateralRaise: Family = front({
  id: "lateral_raise",
  movement: "raises the arms out to the sides to shoulder height, then lowers",
  anchor: "toes",
  at: FRONT_STAND,
  duration: 2200,
  keyframes: keys([0, P({ sh: 10, el: 15, hip: 4 })], [0.45, P({ sh: 85, el: 15, hip: 4 })], [0.55, P({ sh: 85, el: 15, hip: 4 })]),
  cableFrom: { x: 60, y: FLOOR_Y - 4 },
  machine: [{ kind: "pad", at: "elbowN", r: 3 }, { kind: "pad", at: "elbowF", r: 3 }],
  hold: "hands",
  cues: [
    "Stand tall with a soft bend in the elbows.",
    "Lead with the elbows and raise to about shoulder height, no higher.",
    "Don't shrug or swing; lower slowly.",
  ],
});

const yRaise: Family = front({
  id: "y_raise",
  movement: "raises the arms up and out into a Y shape, then lowers",
  anchor: "toes",
  at: FRONT_STAND,
  duration: 2400,
  keyframes: keys([0, P({ sh: 20, el: 10, hip: 4 })], [0.45, P({ sh: 140, el: 5, hip: 4 })], [0.55, P({ sh: 140, el: 5, hip: 4 })]),
  cableFrom: { x: 56, y: FLOOR_Y - 4 },
  hold: "hands",
  cues: [
    "Start with the arms low in front, thumbs up.",
    "Raise them up and out into a Y without shrugging.",
    "Lower slowly.",
  ],
});

const uprightRow: Family = front({
  id: "upright_row",
  movement: "pulls the weight up close to the body until the elbows reach shoulder height, then lowers",
  anchor: "toes",
  at: FRONT_STAND,
  duration: 2200,
  keyframes: keys([0, P({ sh: 12, el: 12, hip: 4 })], [0.45, P({ sh: 85, el: 120, hip: 4 })], [0.55, P({ sh: 85, el: 120, hip: 4 })]),
  cableFrom: { x: 80, y: FLOOR_Y - 4 },
  hold: "hands",
  cues: [
    "Hold the weight in front of your thighs with a grip about shoulder-width.",
    "Lead with the elbows and lift to about chest height, elbows no higher than the shoulders.",
    "Lower slowly; stop if your shoulders pinch.",
  ],
});

const shrug: Family = front({
  id: "shrug",
  movement: "lifts the shoulders straight up toward the ears, pauses, then lowers",
  anchor: "toes",
  at: FRONT_STAND,
  duration: 1800,
  keyframes: keys([0, P({ sh: 8, el: 3, hip: 4 })], [0.4, P({ sh: 8, el: 3, hip: 4, elev: 1 })], [0.55, P({ sh: 8, el: 3, hip: 4, elev: 1 })]),
  cableFrom: { x: 70, y: FLOOR_Y - 4 },
  hold: "hands",
  cues: [
    "Stand tall holding the weight with straight arms.",
    "Lift your shoulders straight up toward your ears; don't roll them.",
    "Pause, then lower all the way.",
  ],
});

const rearDeltFly: Family = front({
  id: "rear_delt_fly",
  movement: "bent forward, raises the arms out to the sides, then lowers",
  anchor: "toes",
  at: FRONT_STAND,
  torsoScale: 0.6,
  duration: 2200,
  keyframes: keys([0, P({ sh: 5, el: 20, hip: 4, kn: 6, neck: 10 })], [0.45, P({ sh: 85, el: 20, hip: 4, kn: 6, neck: 10 })], [0.55, P({ sh: 85, el: 20, hip: 4, kn: 6, neck: 10 })]),
  cableFrom: { x: 60, y: 50 },
  hold: "hands",
  cues: [
    "Hinge forward with a neutral back, arms hanging with soft elbows.",
    "Raise the arms out wide, squeezing the back of the shoulders.",
    "Lower slowly without swinging.",
  ],
});

const reverseFlyMachine: Family = front({
  id: "reverse_fly_machine",
  movement: "sits facing the pad and sweeps the arms back and out to the sides, then returns",
  anchor: "hip",
  at: { x: 80, y: 82 },
  thighScale: 0.35,
  duration: 2200,
  keyframes: keys([0, P({ sh: 35, el: 10, hip: 8, kn: 8 })], [0.45, P({ sh: 95, el: 10, hip: 8, kn: 8 })], [0.55, P({ sh: 95, el: 10, hip: 8, kn: 8 })]),
  scene: [{ kind: "box", x: 66, y: 84, w: 28, h: 4 }],
  machine: [{ kind: "handleAt", at: "handN" }, { kind: "handleAt", at: "handF" }],
  cableFrom: { x: 60, y: 50 },
  hold: "hands",
  cues: [
    "Sit facing the pad with arms straight in front at shoulder height.",
    "Sweep the arms back and out, leading with the backs of the hands.",
    "Return slowly.",
  ],
});

const facePull: Family = side({
  id: "face_pull",
  movement: "pulls the rope toward the face with the elbows high, then lets the arms extend",
  anchor: "toes",
  at: { x: 76, y: FLOOR_Y },
  duration: 2200,
  keyframes: keys([0, P({ lean: -5, sh: 80, el: 5 })], [0.45, P({ lean: -5, sh: 95, el: 130 })], [0.55, P({ lean: -5, sh: 95, el: 130 })]),
  cableFrom: { x: 140, y: 36 },
  hold: "hands",
  cues: [
    "Set the rope at face height and step back.",
    "Pull toward your forehead, elbows high and wide, hands finishing beside your ears.",
    "Let the arms straighten slowly.",
  ],
});

const fly: Family = front({
  id: "fly",
  movement: "opens the arms wide with soft elbows, then hugs them back together in front",
  anchor: "toes",
  at: FRONT_STAND,
  duration: 2400,
  keyframes: keys([0, P({ sh: -12, el: 15, hip: 4 })], [0.45, P({ sh: 85, el: 15, hip: 4 })], [0.55, P({ sh: 85, el: 15, hip: 4 })]),
  cableFrom: { x: 40, y: 30 },
  machine: [{ kind: "pad", at: "elbowN", r: 3 }, { kind: "pad", at: "elbowF", r: 3 }],
  hold: "hands",
  cues: [
    "Keep a slight, fixed bend in the elbows throughout.",
    "Open the arms wide until you feel a chest stretch, shoulders down.",
    "Bring the hands together in a wide hugging arc.",
  ],
});

export const UPPER: Family[] = [
  benchFlat,
  benchIncline,
  benchDecline,
  floorPress,
  skullCrusher,
  pullover,
  pushUp,
  pushUpIncline,
  pushUpDecline,
  pushUpKnee,
  plankRow,
  dip,
  benchDip,
  machinePress,
  machinePressIncline,
  overheadPress,
  pushPress,
  seatedPress,
  arnoldPress,
  landmine,
  pikePushUp,
  handstandPushUp,
  row,
  rowOneArm,
  seatedRow,
  chestSupported,
  sealRow,
  invertedRow,
  pulldown,
  pullUp,
  pullUpNegative,
  straightArmPulldown,
  curl,
  curlBehind,
  preacher,
  spiderCurl,
  concentration,
  inclineCurl,
  wristCurl,
  pushdown,
  overheadExt,
  overheadExtCable,
  tricepsKickback,
  frontRaise,
  lateralRaise,
  yRaise,
  uprightRow,
  shrug,
  rearDeltFly,
  reverseFlyMachine,
  facePull,
  fly,
];

export { plankPose, PU, FRONT_STAND, front, FRONT_RACK };
