import { even, handsTo, jointAt, keys, P, reachAll, type PoseInput } from "../build";
import type { Placement } from "../ik";
import { FLOOR_Y } from "../skeleton";
import type { Family, Pose } from "../types";
import { KNEEL, QUAD, quadruped, side, STAND } from "./lower";
import { front, FRONT_STAND, plankPose, PU } from "./upper";

/** Core, carries, cardio and mobility. */

// Lying on the back, head to the left, knees bent with feet planted.
const SUP: Placement = { view: "side", anchor: "hip", at: { x: 86, y: 107 }, feet: "relative" };
const supFoot = { x: 106, y: FLOOR_Y - 1 };
function supine(lean: number, extra: PoseInput = {}, feet = true): Pose {
  const p = P({ lean, neck: 10, ...extra });
  return feet ? reachAll(p, SUP, { legN: supFoot, legF: supFoot }) : p;
}

const crunch: Family = {
  id: "crunch",
  movement: "lies on the back with knees bent and curls the shoulders off the floor, then lowers",
  ...SUP,
  duration: 2200,
  keyframes: keys([0, supine(-88, { sh: 150, el: 145 })], [0.45, supine(-62, { sh: 150, el: 145, neck: 25 })], [0.55, supine(-62, { sh: 150, el: 145, neck: 25 })]),
  hold: "none",
  cues: [
    "Lie with knees bent and feet flat; hands lightly by your head.",
    "Curl your ribs toward your hips to lift the shoulder blades.",
    "Don't pull on your neck; lower slowly.",
  ],
};

const sitUp: Family = {
  ...crunch,
  id: "sit_up",
  movement: "lies on the back with knees bent and sits all the way up, then lowers",
  duration: 2600,
  keyframes: keys([0, supine(-88, { sh: 30, el: 140 })], [0.45, supine(-10, { sh: 30, el: 140, neck: 15 })], [0.55, supine(-10, { sh: 30, el: 140, neck: 15 })]),
  cues: [
    "Anchor your feet and cross your arms over your chest.",
    "Curl up through the spine until you're sitting tall.",
    "Lower back down one vertebra at a time.",
  ],
};

// Decline bench: head end low on the left, feet hooked high on the right. The thighs keep one angle (hip − lean = 125) and
// the knees one bend, so the hooked ankles stay put under the pad while the torso curls up.
const DECL: Placement = { view: "side", anchor: "hip", at: { x: 84, y: 84 }, feet: "relative" };
const DECL_THIGH = 125;
const declPose = (lean: number, extra: PoseInput = {}) => P({ lean, hip: DECL_THIGH + lean, kn: 105, sh: 30, el: 140, ...extra });
const declineCrunch: Family = {
  id: "decline_crunch",
  movement: "lies on a decline bench with feet hooked and curls the upper body up, then lowers",
  ...DECL,
  duration: 2400,
  keyframes: keys([0, declPose(-110)], [0.45, declPose(-45, { neck: 20 })], [0.55, declPose(-45, { neck: 20 })]),
  scene: [
    // Back pad, running down to the left under the torso, and the seat pad up to the right under the thighs.
    { kind: "bench", x: 86.7, y: 89.3, w: 36, angle: 200 },
    { kind: "bench", x: 86.7, y: 89.3, w: 19, angle: 35, legs: false },
    { kind: "pad", at: "kneeN", r: 2.6 },
    { kind: "pad", at: "ankleN", r: 2.6 },
  ],
  hold: "chest",
  cues: [
    "Hook your feet under the pad and lie back on the bench.",
    "Curl up by bringing your ribs toward your hips.",
    "Lower slowly without dropping.",
  ],
};

const cableCrunch: Family = {
  id: "cable_crunch",
  movement: "kneels holding the rope by the head and curls the chest toward the knees, then rises",
  ...KNEEL,
  at: { x: 54, y: FLOOR_Y - 2 },
  duration: 2400,
  keyframes: keys([0, P({ lean: 25, hip: 45, kn: 110, ft: 55, sh: 150, el: 135, neck: 10 })], [0.45, P({ lean: 80, hip: 90, kn: 100, ft: 55, sh: 150, el: 135, neck: 30 })], [0.55, P({ lean: 80, hip: 90, kn: 100, ft: 55, sh: 150, el: 135, neck: 30 })]),
  cableFrom: { x: 70, y: 6 },
  hold: "hands",
  cues: [
    "Kneel facing the pulley with the rope beside your head.",
    "Curl your ribs down toward your hips, rounding through the middle.",
    "Hips stay still; rise slowly.",
  ],
};

const machineCrunch: Family = {
  id: "machine_crunch",
  view: "side",
  movement: "sits in the machine and curls the chest down toward the hips, then returns",
  anchor: "hip",
  at: { x: 66, y: 92 },
  feet: "relative",
  duration: 2400,
  keyframes: keys([0, P({ lean: -5, hip: 85, kn: 85, sh: 40, el: 130 })], [0.45, P({ lean: 35, hip: 120, kn: 85, sh: 40, el: 130, neck: 20 })], [0.55, P({ lean: 35, hip: 120, kn: 85, sh: 40, el: 130, neck: 20 })]),
  scene: [{ kind: "seat", x: 52, y: 96, w: 22 }, { kind: "handleAt", at: "handN" }],
  hold: "none",
  cues: [
    "Sit tall with your chest against the pad or handles in hand.",
    "Curl forward by drawing your ribs toward your hips.",
    "Return slowly without letting the weights touch.",
  ],
};

const bicycle: Family = {
  id: "bicycle_crunch",
  movement: "lies with shoulders lifted, hands by the head, and pedals the knees in and out",
  ...SUP,
  duration: 2000,
  keyframes: even(
    supine(-68, { sh: 160, el: 140, neck: 20, hipN: 105, knN: 100, hipF: 35, knF: 8 }, false),
    supine(-68, { sh: 160, el: 140, neck: 20, hipN: 35, knN: 8, hipF: 105, knF: 100 }, false),
  ),
  hold: "none",
  cues: [
    "Lift your shoulders and hold your hands lightly by your head.",
    "Bring one knee in as the other leg straightens, turning your chest toward the bent knee.",
    "Keep your lower back pressed down and move steadily.",
  ],
};

const legRaiseLying: Family = {
  id: "leg_raise_lying",
  movement: "lies on the back and raises straight legs to vertical, then lowers them slowly",
  ...SUP,
  duration: 2600,
  keyframes: keys([0, supine(-90, { hip: 8, kn: 3, sh: 5, el: 0, ft: -10 }, false)], [0.45, supine(-90, { hip: 88, kn: 5, sh: 5, el: 0, ft: 10 }, false)], [0.55, supine(-90, { hip: 88, kn: 5, sh: 5, el: 0, ft: 10 }, false)]),
  hold: "none",
  cues: [
    "Lie flat with arms by your sides and lower back pressed down.",
    "Lift straight legs until they point at the ceiling.",
    "Lower slowly, stopping before your back arches.",
  ],
};

const vUp: Family = {
  id: "v_up",
  movement: "lies flat and lifts the arms and legs together to meet over the hips, then lowers",
  ...SUP,
  duration: 2400,
  keyframes: keys([0, supine(-88, { hip: 5, kn: 3, sh: 175, el: 5 }, false)], [0.45, supine(-35, { hip: 105, kn: 5, sh: 115, el: 5, neck: 15 }, false)], [0.55, supine(-35, { hip: 105, kn: 5, sh: 115, el: 5, neck: 15 }, false)]),
  hold: "none",
  cues: [
    "Lie long with arms overhead and legs straight.",
    "Lift arms and legs together, reaching for your toes and balancing on your hips.",
    "Lower slowly to just above the floor.",
  ],
};

const deadBug: Family = {
  id: "dead_bug",
  movement: "lies with arms up and knees bent, then reaches one arm back while the opposite leg straightens",
  ...SUP,
  duration: 2800,
  keyframes: even(
    supine(-90, { sh: 90, el: 0, hip: 90, kn: 90, ft: 0 }, false),
    supine(-90, { shN: 170, shF: 90, el: 0, hipN: 90, knN: 90, hipF: 20, knF: 3 }, false),
    supine(-90, { sh: 90, el: 0, hip: 90, kn: 90 }, false),
    supine(-90, { shN: 90, shF: 170, el: 0, hipN: 20, knN: 3, hipF: 90, knF: 90 }, false),
  ),
  hold: "none",
  cues: [
    "Lie with arms pointing up and knees bent over your hips.",
    "Press your lower back into the floor the whole time.",
    "Slowly reach one arm overhead and the opposite leg out, then switch.",
  ],
};

const hollowHold: Family = {
  id: "hollow_hold",
  movement: "lies on the back with shoulders and legs lifted in a shallow curve and holds",
  ...SUP,
  duration: 3000,
  keyframes: even(supine(-74, { hip: 32, kn: 3, sh: 160, el: 5, neck: 15 }, false), supine(-72, { hip: 34, kn: 3, sh: 160, el: 5, neck: 15 }, false)),
  hold: "none",
  cues: [
    "Press your lower back into the floor.",
    "Lift shoulders and straight legs a few inches, arms reaching long.",
    "Bend the knees or bring the arms in to make it easier; breathe.",
  ],
};

// Hanging core.
const HANG: Placement = { view: "side", anchor: "wrist", at: { x: 84, y: 14 }, feet: "relative" };
const hangBase = { lean: -3, sh: 172, el: 3 };
const legRaiseHanging: Family = {
  id: "leg_raise_hanging",
  movement: "hangs from a bar and raises straight legs to hip height, then lowers",
  ...HANG,
  duration: 2600,
  keyframes: keys([0, P({ ...hangBase, hip: 3, kn: 3 })], [0.45, P({ ...hangBase, lean: -12, hip: 95, kn: 5 })], [0.55, P({ ...hangBase, lean: -12, hip: 95, kn: 5 })]),
  scene: [{ kind: "bar", x: 84, y: 12.5 }],
  hold: "none",
  cues: [
    "Hang with shoulders active, not shrugged.",
    "Raise the legs by tilting your pelvis up; avoid swinging.",
    "Lower slowly to a dead stop.",
  ],
};

const kneeRaiseHanging: Family = {
  ...legRaiseHanging,
  id: "knee_raise_hanging",
  movement: "hangs from a bar and brings the knees up toward the chest, then lowers",
  keyframes: keys([0, P({ ...hangBase, hip: 3, kn: 5 })], [0.45, P({ ...hangBase, lean: -10, hip: 110, kn: 100 })], [0.55, P({ ...hangBase, lean: -10, hip: 110, kn: 100 })]),
  cues: [
    "Hang from the bar with shoulders engaged.",
    "Draw your knees toward your chest, curling the pelvis up.",
    "Lower with control and no swing.",
  ],
};

const toesToBar: Family = {
  ...legRaiseHanging,
  id: "toes_to_bar",
  movement: "hangs from a bar and lifts the feet all the way up to touch it, then lowers",
  duration: 2800,
  keyframes: keys([0, P({ ...hangBase, hip: 3, kn: 3 })], [0.45, P({ lean: -35, sh: 150, el: 5, hip: 145, kn: 20 })], [0.55, P({ lean: -35, sh: 150, el: 5, hip: 145, kn: 20 })]),
  cues: [
    "Hang with an active grip and shoulders pulled down.",
    "Press the bar down with straight arms as you lift your toes to it.",
    "Lower slowly to a full hang.",
  ],
};

const deadHang: Family = {
  id: "dead_hang",
  movement: "hangs from a bar with straight arms and holds",
  ...HANG,
  duration: 3000,
  keyframes: even(P({ ...hangBase, hip: 3, kn: 10, elev: 1 }), P({ ...hangBase, hip: 3, kn: 10, elev: 0.3 })),
  scene: [{ kind: "bar", x: 84, y: 12.5 }],
  hold: "none",
  cues: [
    "Grip the bar about shoulder-width and hang with straight arms.",
    "Keep a gentle pull of the shoulders away from the ears.",
    "Breathe and hold; step down before your grip fails completely.",
  ],
};

// Planks.
const PLANK: Placement = { view: "side", anchor: "toes", at: { x: 34, y: FLOOR_Y } };
function forearmPlank(elev = 0): Pose {
  const base = P({ lean: 79, hip: 0, kn: 0, ft: 80, neck: -5, elev });
  const s = jointAt(base, PLANK, "shoulder");
  return handsTo(base, PLANK, { x: s.x + 13, y: FLOOR_Y - 2 });
}
const plank: Family = {
  id: "plank",
  movement: "holds a straight line on the forearms and toes",
  ...PLANK,
  duration: 3000,
  keyframes: even(forearmPlank(0), forearmPlank(0.5)),
  hold: "none",
  cues: [
    "Elbows under shoulders, body straight from head to heels.",
    "Squeeze your glutes and brace as if about to be poked in the stomach.",
    "Keep breathing; stop when your hips start to sag.",
  ],
};

const plankTap: Family = {
  id: "plank_tap",
  movement: "holds a high plank and lifts one hand to tap the opposite shoulder, then switches",
  ...PU,
  duration: 2000,
  keyframes: keys([0, plankPose(66, FLOOR_Y - 4)], [0.25, { ...plankPose(66, FLOOR_Y - 4), shN: 60, elN: 140 }], [0.5, plankPose(66, FLOOR_Y - 4)], [0.75, { ...plankPose(66, FLOOR_Y - 4), shF: 60, elF: 140 }]),
  hold: "none",
  cues: [
    "Hold a high plank with feet a little wider than usual.",
    "Lift one hand to touch the opposite shoulder without rocking the hips.",
    "Alternate sides slowly.",
  ],
};

const sidePlank: Family = front({
  id: "side_plank",
  movement: "holds the body in a straight line on one forearm and the side of the foot",
  anchor: "toesF",
  at: { x: 30, y: FLOOR_Y - 4 },
  duration: 3000,
  keyframes: even(P({ lean: 72, hip: 0, kn: 0, shN: 72, elN: 90, shF: 15, elF: 10 }), P({ lean: 70, hip: 4, kn: 0, shN: 70, elN: 90, shF: 15, elF: 10 })),
  hold: "none",
  cues: [
    "Elbow under the shoulder, feet stacked.",
    "Lift your hips so your body forms a straight line.",
    "Hold without letting the hips drop or roll.",
  ],
});

const birdDog: Family = {
  id: "bird_dog",
  movement: "on hands and knees, reaches one arm forward and the opposite leg back, then switches",
  ...QUAD,
  duration: 3000,
  keyframes: even(quadruped(), quadruped({ shN: 170, elN: 3, hipF: -15, knF: 3 }), quadruped(), quadruped({ shN: 170, elN: 3, hipF: -15, knF: 3 })),
  hold: "none",
  cues: [
    "Hands under shoulders, knees under hips, back flat.",
    "Reach one arm forward and the opposite leg back until both are level with your back.",
    "Keep the hips square; pause, return and switch.",
  ],
};

const AB: Placement = { view: "side", anchor: "knee", at: { x: 46, y: FLOOR_Y - 2 }, feet: "relative" };
function abPose(lean: number, hip: number, handX: number): Pose {
  return handsTo(P({ lean, hip, kn: 90 - lean + hip, ft: 55 }), AB, { x: handX, y: FLOOR_Y - 4 });
}
const abWheel: Family = {
  id: "ab_wheel",
  movement: "kneels and rolls the wheel forward until the body is long, then pulls it back",
  ...AB,
  duration: 3000,
  keyframes: keys([0, abPose(45, 75, 66)], [0.45, abPose(72, 15, 98)], [0.55, abPose(72, 15, 98)]),
  scene: [{ kind: "wheelAt", at: "handN" }, { kind: "mat", x: 30, w: 30 }],
  hold: "none",
  cues: [
    "Kneel holding the wheel under your shoulders.",
    "Roll forward slowly, keeping your ribs down and back from arching.",
    "Go only as far as you can pull back with your abs.",
  ],
};

const MC: Placement = { view: "side", anchor: "wrist", at: { x: 104, y: FLOOR_Y - 8.5 } };
const mcBase = { lean: 68, ft: 80, neck: -5 };
function mcPose(hipN: number, knN: number, hipF: number, knF: number): Pose {
  return P({ ...mcBase, sh: 68, el: 0, hipN, knN, hipF, knF });
}
const mountainClimber: Family = {
  id: "mountain_climber",
  movement: "holds a high plank and drives the knees toward the chest one after the other",
  ...MC,
  duration: 1200,
  keyframes: even(mcPose(95, 110, 0, 0), mcPose(0, 0, 95, 110)),
  hold: "none",
  cues: [
    "Start in a high plank, hands under shoulders.",
    "Drive one knee toward your chest, then switch quickly.",
    "Keep the hips level with your shoulders.",
  ],
};

// Pallof press, side view: the pulley is beside the body (toward the viewer's side), level with the chest, so its cable
// runs from the column at the chest straight out to the hands as they press forward. Pressing it away resists the twist.
const PALLOF_AT = { x: 76, y: FLOOR_Y };
const pallofChest = P({ hip: 15, kn: 18, lean: 3, sh: 35, el: 125 });
const pallofOut = P({ hip: 15, kn: 18, lean: 3, sh: 85, el: 5 });
const pallofWhere: Placement = { view: "side", anchor: "toes", at: PALLOF_AT };
// The column stands beside the body (level with the shoulder in this view), its pulley at the height of the hands.
const pallofPulley = { x: jointAt(pallofChest, pallofWhere, "shoulder").x, y: jointAt(pallofChest, pallofWhere, "wristN").y };
const pallof: Family = side({
  id: "pallof_press",
  movement: "stands side-on to the pulley and presses the handle straight out from the chest, resisting the twist",
  anchor: "toes",
  at: PALLOF_AT,
  duration: 2600,
  keyframes: keys([0, pallofChest], [0.4, pallofOut], [0.6, pallofOut]),
  // Drawn before the figure, so the body hides the column where it stands beside it.
  scene: [{ kind: "rails", x: pallofPulley.x, y1: 6, y2: FLOOR_Y, angle: 180 }],
  cableFrom: pallofPulley,
  hold: "hands",
  cues: [
    "Stand side-on to the pulley with the handle at your chest.",
    "Press it straight out and hold, not letting your body turn.",
    "Bring it back to the chest slowly.",
  ],
});

const RT = { view: "front" as const, anchor: "hip" as const, at: { x: 80, y: 96 } };
const russianTwist: Family = {
  id: "russian_twist",
  ...RT,
  movement: "sits leaning back with feet up and turns the shoulders side to side",
  thighScale: 0.35,
  duration: 2000,
  keyframes: keys(
    [0, P({ lean: 0, hip: 60, kn: 120, sh: 25, el: 70 })],
    [0.25, P({ lean: 18, hip: 60, kn: 120, shN: 50, elN: 20, shF: 0, elF: 110 })],
    [0.5, P({ lean: 0, hip: 60, kn: 120, sh: 25, el: 70 })],
    [0.75, P({ lean: -18, hip: 60, kn: 120, shF: 50, elF: 20, shN: 0, elN: 110 })],
  ),
  hold: "between",
  cues: [
    "Sit leaning back with a long spine, feet down or lifted.",
    "Turn your shoulders and the weight from side to side.",
    "Move from your ribs, not just your arms.",
  ],
};

const woodchopper: Family = side({
  id: "woodchopper",
  movement: "pulls the handle diagonally from high to low across the body with straight arms",
  anchor: "toes",
  at: { x: 64, y: FLOOR_Y },
  duration: 2400,
  keyframes: keys([0, P({ lean: -5, sh: 160, el: 8, hip: 5, kn: 8 })], [0.45, P({ lean: 25, sh: 45, el: 8, hip: 40, kn: 35 })], [0.55, P({ lean: 25, sh: 45, el: 8, hip: 40, kn: 35 })]),
  cableFrom: { x: 140, y: 12 },
  hold: "hands",
  cues: [
    "Set the pulley high and stand side-on with arms long.",
    "Rotate through your torso and hips to pull the handle down across to the opposite knee.",
    "Return slowly; arms stay fairly straight.",
  ],
});

// Carries and walking.
const WALK = { view: "side" as const, anchor: "hip" as const, at: { x: 80, y: 75.5 }, feet: "flat" as const };
function gait(stride: number, arms: { swing: number; el: number }, extra: PoseInput = {}): Family["keyframes"] {
  const s = stride;
  return even(
    P({ hipN: s, knN: 5, hipF: -s * 0.7, knF: 12, ftF: 20, shN: -arms.swing, shF: arms.swing, el: arms.el, ...extra }),
    P({ rise: 3, hipN: 0, knN: 5, hipF: s * 0.6, knF: 55, shN: 0, shF: 0, el: arms.el, ...extra }),
    P({ hipF: s, knF: 5, hipN: -s * 0.7, knN: 12, ftN: 20, shF: -arms.swing, shN: arms.swing, el: arms.el, ...extra }),
    P({ rise: 3, hipF: 0, knF: 5, hipN: s * 0.6, knN: 55, shN: 0, shF: 0, el: arms.el, ...extra }),
  );
}
const carry: Family = {
  id: "carry",
  ...WALK,
  movement: "walks tall holding heavy weights at the sides",
  duration: 1600,
  keyframes: gait(20, { swing: 0, el: 3 }),
  hold: "hands",
  cues: [
    "Pick the weights up with a flat back and stand tall.",
    "Walk with short, steady steps, shoulders down and ribs stacked over hips.",
    "Don't let the weights swing or pull you sideways.",
  ],
};
const carrySuitcase: Family = { ...carry, id: "carry_suitcase", movement: "walks tall holding one heavy weight at one side", hold: "nearHand" };

const walk: Family = {
  id: "walk",
  ...WALK,
  movement: "walks at a steady pace with a relaxed arm swing",
  duration: 1400,
  keyframes: gait(22, { swing: 20, el: 20 }),
  hold: "none",
  cues: ["Stand tall and look ahead.", "Land on the heel and roll through to push off the toes.", "Let the arms swing naturally."],
};
const treadmillWalk: Family = { ...walk, id: "treadmill_walk", scene: [{ kind: "treadmill", x: 40, w: 84 }], at: { x: 80, y: 72.5 } };

const run: Family = {
  id: "run",
  ...WALK,
  movement: "runs with a light, quick stride and bent arms",
  duration: 900,
  keyframes: even(
    P({ lean: 10, hipN: 35, knN: 20, hipF: -15, knF: 25, ftF: 25, shN: -40, shF: 50, el: 90 }),
    P({ lean: 10, rise: 5, hipN: 10, knN: 35, hipF: 50, knF: 100, ftF: 25, shN: 0, shF: 0, el: 90 }),
    P({ lean: 10, hipF: 35, knF: 20, hipN: -15, knN: 25, ftN: 25, shF: -40, shN: 50, el: 90 }),
    P({ lean: 10, rise: 5, hipF: 10, knF: 35, hipN: 50, knN: 100, ftN: 25, shN: 0, shF: 0, el: 90 }),
  ),
  hold: "none",
  cues: [
    "Run tall with a slight lean from the ankles.",
    "Land with your foot under your hips, not far in front.",
    "Keep arms bent and relaxed, swinging front to back.",
  ],
};
const treadmillRun: Family = { ...run, id: "treadmill_run", scene: [{ kind: "treadmill", x: 40, w: 84 }], at: { x: 80, y: 72.5 } };

const highKnees: Family = {
  ...run,
  id: "high_knees",
  movement: "runs in place driving the knees up to hip height",
  duration: 800,
  keyframes: even(
    P({ rise: 3, hipN: 90, knN: 95, hipF: 0, knF: 3, ftF: 20, shN: -30, shF: 50, el: 90 }),
    P({ rise: 3, hipF: 90, knF: 95, hipN: 0, knN: 3, ftN: 20, shF: -30, shN: 50, el: 90 }),
  ),
  cues: ["Stay tall on the balls of your feet.", "Drive each knee up to about hip height.", "Pump the arms in time with the legs."],
};

const BIKE: Placement = { view: "side", anchor: "hip", at: { x: 64, y: 72 }, feet: "relative" };
const crank = { x: 74, y: 98 };
function pedal(deg: number): Pose {
  const r = 7;
  const a = (deg * Math.PI) / 180;
  const n = { x: crank.x + Math.sin(a) * r, y: crank.y + Math.cos(a) * r - 2 };
  const f = { x: crank.x - Math.sin(a) * r, y: crank.y - Math.cos(a) * r - 2 };
  const base = P({ lean: 35, ft: 0 });
  return handsTo(reachAll(base, BIKE, { legN: n, legF: f }), BIKE, { x: 93, y: 63 });
}
const bike: Family = {
  id: "bike",
  ...BIKE,
  movement: "pedals smoothly in circles while seated",
  duration: 1200,
  keyframes: even(pedal(0), pedal(90), pedal(180), pedal(270)),
  scene: [{ kind: "bike", x: 64, y: 75 }],
  hold: "none",
  cues: [
    "Set the seat so your knee is just slightly bent at the bottom of the pedal stroke.",
    "Push and pull in smooth circles.",
    "Keep your upper body relaxed.",
  ],
};

const ROW: Placement = { view: "side", anchor: "hip", at: { x: 52, y: 102 }, feet: "relative" };
const footplate = { x: 112, y: 104 };
function rowPose(dx: number, lean: number, hand: { x: number; y: number }): Pose {
  const base = P({ dx, lean, ft: 0 });
  return handsTo(reachAll(base, ROW, { legN: footplate, legF: footplate }), ROW, hand);
}
const rower: Family = {
  id: "rower",
  ...ROW,
  movement: "drives with the legs, swings back and pulls the handle in, then reverses the order",
  duration: 2400,
  keyframes: keys(
    [0, rowPose(30, 25, { x: 116, y: 88 })],
    [0.3, rowPose(4, -10, { x: 96, y: 90 })],
    [0.42, rowPose(0, -22, { x: 66, y: 86 })],
    [0.6, rowPose(4, 20, { x: 100, y: 90 })],
  ),
  scene: [{ kind: "rower", x: 30, w: 96 }],
  hold: "none",
  cues: [
    "On the drive: legs push first, then lean back slightly, then pull the handle to your lower ribs.",
    "On the return: arms out, lean forward from the hips, then bend the knees.",
    "Keep your back long and shoulders relaxed.",
  ],
};

const jumpRope: Family = side({
  id: "jump_rope",
  movement: "hops lightly on the balls of the feet while turning the rope with the wrists",
  anchor: "toes",
  at: STAND,
  duration: 800,
  keyframes: even(P({ kn: 8, ft: 25, sh: 15, el: 45 }), P({ rise: 4, kn: 4, ft: 35, sh: 15, el: 45 })),
  hold: "none",
  cues: ["Stay on the balls of your feet with small, quick hops.", "Turn the rope with your wrists, elbows close to your sides.", "Land softly with slightly bent knees."],
});

const stairs: Family = {
  id: "stairs",
  ...WALK,
  movement: "steps up one stair after another, holding the rail lightly",
  duration: 1600,
  keyframes: even(
    P({ lean: 10, hipN: 75, knN: 85, hipF: -5, knF: 5, sh: 45, el: 50 }),
    P({ lean: 10, rise: 6, hipN: 20, knN: 20, hipF: 40, knF: 70, sh: 45, el: 50 }),
    P({ lean: 10, hipF: 75, knF: 85, hipN: -5, knN: 5, sh: 45, el: 50 }),
    P({ lean: 10, rise: 6, hipF: 20, knF: 20, hipN: 40, knN: 70, sh: 45, el: 50 }),
  ),
  scene: [{ kind: "box", x: 60, y: 104, w: 70, h: 8 }],
  at: { x: 80, y: 72 },
  hold: "none",
  cues: ["Stand tall and hold the rails only for balance.", "Push through the whole foot on each step.", "Keep a steady rhythm you can breathe through."],
};

const swim: Family = {
  id: "swim",
  view: "side",
  movement: "lies flat in the water, reaching and pulling with alternate arms and kicking from the hips",
  anchor: "hip",
  at: { x: 70, y: 62 },
  feet: "relative",
  duration: 1800,
  keyframes: even(
    P({ lean: 90, shN: 178, shF: 0, el: 10, hipN: 8, hipF: -8, kn: 10, ft: 50, neck: -5 }),
    P({ lean: 90, shN: 90, shF: 90, elN: 30, elF: 120, hipN: -8, hipF: 8, kn: 10, ft: 50, neck: -5 }),
    P({ lean: 90, shN: 0, shF: 178, el: 10, hipN: 8, hipF: -8, kn: 10, ft: 50, neck: -5 }),
    P({ lean: 90, shN: 90, shF: 90, elN: 120, elF: 30, hipN: -8, hipF: 8, kn: 10, ft: 50, neck: -5 }),
  ),
  hold: "none",
  cues: ["Keep your body long and flat near the surface.", "Reach forward, then pull the water back under your body.", "Kick from the hips with fairly straight legs and breathe to the side."],
};

const skiErg: Family = side({
  id: "ski_erg",
  movement: "pulls the handles from overhead down past the hips, hinging forward, then rises",
  anchor: "toes",
  at: { x: 72, y: FLOOR_Y },
  duration: 1800,
  keyframes: keys([0, P({ sh: 165, el: 10, ft: 10 })], [0.4, P({ lean: 50, hip: 55, kn: 30, sh: 20, el: 10 })], [0.55, P({ lean: 50, hip: 55, kn: 30, sh: 20, el: 10 })]),
  cableFrom: { x: 96, y: 4 },
  hold: "hands",
  cues: ["Reach tall with the handles overhead.", "Pull down by hinging at the hips and bending the knees a little.", "Finish with hands past the hips, then rise back up."],
});

const burpeeHands = { x: 100, y: FLOOR_Y - 2 };
const BUR: Placement = { view: "side", anchor: "toes", at: STAND };
const burpee: Family = {
  id: "burpee",
  movement: "squats, places the hands down, jumps the feet back to a plank, jumps them in and jumps up",
  ...BUR,
  duration: 3200,
  keyframes: keys(
    [0, P({})],
    [0.18, handsTo(P({ lean: 60, hip: 125, kn: 108 }), BUR, burpeeHands)],
    [0.35, handsTo(P({ dx: -34, lean: 68, hip: 0, kn: 0, ft: 80 }), BUR, burpeeHands)],
    [0.5, handsTo(P({ dx: -34, lean: 68, hip: 0, kn: 0, ft: 80 }), BUR, burpeeHands)],
    [0.65, handsTo(P({ lean: 60, hip: 125, kn: 108 }), BUR, burpeeHands)],
    [0.8, P({ rise: 10, ft: 35, sh: 170, el: 5 })],
  ),
  hold: "none",
  cues: ["Squat down and plant your hands just in front of your feet.", "Jump the feet back to a strong plank, then jump them back in.", "Stand and jump, reaching up; land softly."],
};

const JJ = { view: "front" as const, anchor: "hip" as const, at: { x: 80, y: 76.7 } };
const jumpingJacks: Family = {
  id: "jumping_jacks",
  ...JJ,
  movement: "jumps the feet out wide while swinging the arms overhead, then back together",
  duration: 1000,
  keyframes: even(P({ rise: 3.6, hip: 0, kn: 0, sh: 10, el: 5 }), P({ hip: 22, kn: 0, sh: 165, el: 5 })),
  hold: "none",
  cues: ["Land softly on the balls of your feet.", "Jump the feet wide as the arms sweep overhead.", "Jump back together and repeat at a steady pace."],
};

const battleRopes: Family = side({
  id: "battle_ropes",
  movement: "holds a half squat and whips the ropes up and down with alternating arms",
  anchor: "toes",
  at: { x: 62, y: FLOOR_Y },
  duration: 800,
  keyframes: even(P({ lean: 25, hip: 60, kn: 60, shN: 70, shF: 20, el: 25 }), P({ lean: 25, hip: 60, kn: 60, shN: 20, shF: 70, el: 25 })),
  scene: [
    { kind: "rope", at: "handN", to: { x: 150, y: FLOOR_Y - 2 } },
    { kind: "rope", at: "handF", to: { x: 150, y: FLOOR_Y - 2 } },
  ],
  hold: "none",
  cues: ["Sit into a half squat with your chest up.", "Drive the arms up and down quickly, alternating sides.", "Keep your back neutral and breathe."],
});

const sledPush: Family = {
  id: "sled_push",
  view: "side",
  movement: "leans into the sled with bent arms and drives it forward with short, powerful steps",
  anchor: "wrist",
  at: { x: 108, y: 70 },
  duration: 1400,
  keyframes: even(
    reachAll(P({ lean: 55, sh: 85, el: 80, ftF: 30 }), { view: "side", anchor: "wrist", at: { x: 108, y: 70 } }, { legN: { x: 86, y: FLOOR_Y - 3 }, legF: { x: 50, y: FLOOR_Y - 5 } }),
    reachAll(P({ lean: 55, sh: 85, el: 80, ftN: 30 }), { view: "side", anchor: "wrist", at: { x: 108, y: 70 } }, { legN: { x: 50, y: FLOOR_Y - 5 }, legF: { x: 86, y: FLOOR_Y - 3 } }),
  ),
  scene: [{ kind: "sled", at: "handN" }],
  hold: "none",
  cues: ["Lean into the handles with a straight line from head to heel.", "Drive with short, powerful steps through the balls of your feet.", "Keep your back neutral and arms firm."],
};

// Mobility.
const HK: Placement = { view: "side", anchor: "kneeF", at: { x: 60, y: FLOOR_Y - 2 }, feet: "flat" };
function halfKneel(lean: number, hipF: number, extra: PoseInput = {}, frontFoot = { x: 100, y: FLOOR_Y }): Pose {
  const base = P({ lean, hipF, knF: hipF - lean + 90, ftF: 148, el: 5, ...extra });
  return reachAll(base, HK, { legN: frontFoot });
}
const hipFlexorStretch: Family = {
  id: "hip_flexor_stretch",
  movement: "kneels on one knee and gently shifts the hips forward, then eases back",
  ...HK,
  duration: 3400,
  keyframes: even(halfKneel(0, -5, { sh: 0 }), halfKneel(-3, -25, { sh: 0 })),
  scene: [{ kind: "mat", x: 40, w: 70 }],
  hold: "none",
  cues: ["Kneel on one knee with the front foot well ahead.", "Tuck your tailbone and squeeze the back glute.", "Shift the hips forward gently until you feel the front of the back hip stretch."],
};

const couchStretch: Family = {
  id: "couch_stretch",
  view: "side",
  movement: "kneels with the back foot raised against a wall and lifts the chest to stretch the front of the thigh",
  anchor: "kneeF",
  at: { x: 56, y: FLOOR_Y - 2 },
  feet: "relative",
  duration: 3400,
  keyframes: even(
    reachAll(P({ lean: 25, hipF: -5, knF: 145, ftF: 10, el: 5 }), { view: "side", anchor: "kneeF", at: { x: 56, y: FLOOR_Y - 2 }, feet: "relative" }, { legN: { x: 98, y: FLOOR_Y } }),
    reachAll(P({ lean: 0, hipF: -25, knF: 145, ftF: 10, el: 5 }), { view: "side", anchor: "kneeF", at: { x: 56, y: FLOOR_Y - 2 }, feet: "relative" }, { legN: { x: 98, y: FLOOR_Y } }),
  ),
  scene: [{ kind: "wall", x: 46 }, { kind: "mat", x: 46, w: 60 }],
  hold: "none",
  cues: ["Kneel with your back knee near the wall and that shin up against it.", "Squeeze the back glute and slowly bring your chest up.", "Stop at a strong stretch you can breathe through."],
};

const hamstringStretch: Family = side({
  id: "hamstring_stretch",
  movement: "stands and folds forward from the hips with soft knees, reaching toward the toes",
  anchor: "toes",
  at: STAND,
  duration: 3600,
  keyframes: keys([0, P({ el: 5 })], [0.4, P({ lean: 85, hip: 95, kn: 8, sh: 85, el: 5, neck: 10 })], [0.7, P({ lean: 85, hip: 95, kn: 8, sh: 85, el: 5, neck: 10 })]),
  hold: "none",
  cues: ["Stand tall and hinge forward from the hips.", "Keep a slight bend in the knees and a long back.", "Hang at a gentle stretch and breathe; don't bounce."],
});

// Pigeon: sitting low on the folded front leg (knee forward on the floor, shin folded back under the body) with the
// back leg long behind; hands on the floor, walking forward as the chest folds.
const PIG: Placement = { view: "side", anchor: "hip", at: { x: 80, y: 97 }, feet: "relative" };
// Absolute thigh angles: front thigh 60° (forward and down to the floor), back thigh −60° (back and down).
const pigeonPose = (lean: number, handX: number) =>
  reachAll(P({ lean, hipN: 60 + lean, knN: 140, ftN: -45, hipF: -60 + lean, knF: 25, ftF: 60, neck: 10 }), PIG, {
    armN: { x: handX, y: FLOOR_Y - 5 },
    armF: { x: handX - 2, y: FLOOR_Y - 5 },
  });
const pigeon: Family = {
  id: "pigeon",
  movement: "sits with one shin folded in front and the other leg long behind, then folds the chest forward",
  ...PIG,
  duration: 3600,
  keyframes: keys([0, pigeonPose(40, 97)], [0.45, pigeonPose(70, 118)], [0.7, pigeonPose(70, 118)]),
  hold: "none",
  cues: ["Bring one shin forward and stretch the other leg straight back.", "Keep your hips square to the front.", "Walk your hands forward and fold only as far as is comfortable."],
};

const lungeRotation: Family = {
  id: "lunge_rotation",
  movement: "holds a deep lunge and reaches one arm up and back, opening the chest",
  ...HK,
  duration: 3400,
  keyframes: even(halfKneel(5, -10, { shN: 0, shF: 0 }), halfKneel(0, -15, { shN: 170, elN: 5, shF: 0 })),
  hold: "none",
  cues: ["Step into a long lunge with the back knee down.", "Reach one arm up and turn your chest toward the front knee.", "Breathe and switch sides."],
};

const deepSquatHold: Family = side({
  id: "deep_squat_hold",
  movement: "sits in a deep squat and holds, chest up",
  anchor: "toes",
  at: STAND,
  duration: 3000,
  keyframes: even(P({ lean: 35, hip: 135, kn: 128, sh: 60, el: 90 }), P({ lean: 32, hip: 133, kn: 128, sh: 60, el: 90, elev: 0.4 })),
  hold: "none",
  cues: ["Sit down as deep as you can with heels on the floor.", "Push your knees out gently with your elbows and lift your chest.", "Breathe slowly and hold; hold onto something if needed."],
});

const doorwayStretch: Family = side({
  id: "doorway_stretch",
  movement: "places a bent arm on a door frame and leans gently forward to stretch the chest",
  anchor: "toes",
  at: { x: 80, y: FLOOR_Y },
  duration: 3400,
  keyframes: even(P({ shN: -70, elN: 90, shF: 0, el: 10, lean: 2 }), P({ shN: -72, elN: 90, shF: 0, lean: 10, hipF: -10, knF: 10 })),
  scene: [{ kind: "rails", x: 60, y1: 10, y2: FLOOR_Y }],
  hold: "none",
  cues: ["Place your forearm on the frame with the elbow at shoulder height.", "Step through and lean gently until you feel the chest open.", "Keep the shoulder down and breathe."],
});

const CHILD: Placement = { view: "side", anchor: "knee", at: { x: 60, y: FLOOR_Y - 2 }, feet: "relative" };
function childPose(lean: number): Pose {
  const thigh = 55;
  return handsTo(P({ lean, hip: thigh + lean, kn: thigh + 90, ft: 60, neck: 15 }), CHILD, { x: 116, y: FLOOR_Y - 2 });
}
const childsPose: Family = {
  id: "childs_pose",
  movement: "kneels, sits back toward the heels and rests the chest down with arms reaching forward",
  ...CHILD,
  duration: 3600,
  keyframes: even(childPose(92), childPose(88)),
  hold: "none",
  cues: ["Kneel and sit back toward your heels, knees as wide as feels good.", "Walk your hands forward and let your chest sink.", "Breathe slowly into your back."],
};

const catCow: Family = {
  id: "cat_cow",
  movement: "on hands and knees, rounds the back and tucks the chin, then lifts the chest and looks forward",
  ...QUAD,
  duration: 3400,
  keyframes: even(quadruped({ neck: 30, elev: 1 }, 72), quadruped({ neck: -25 }, 66)),
  hold: "none",
  cues: ["Hands under shoulders, knees under hips.", "Breathe out and round your back, tucking chin and tailbone.", "Breathe in and let your belly drop as you lift your chest and gaze."],
};

const openBook: Family = front({
  id: "open_book",
  movement: "lies on one side and sweeps the top arm over to open the chest, then returns",
  anchor: "hip",
  at: { x: 90, y: 102 },
  duration: 3400,
  keyframes: keys([0, P({ lean: 90, hip: 0, kn: 0, shN: 170, elN: 120, shF: 175, elF: 5 })], [0.45, P({ lean: 90, hip: 0, kn: 0, shN: 170, elN: 120, shF: 20, elF: 5 })], [0.6, P({ lean: 90, hip: 0, kn: 0, shN: 170, elN: 120, shF: 20, elF: 5 })]),
  hold: "none",
  cues: ["Lie on your side with knees bent and arms out in front.", "Sweep the top arm up and over, turning your chest to the ceiling.", "Let your eyes follow the hand; return slowly."],
});

const CALF: Placement = { view: "side", anchor: "toes", at: { x: 96, y: FLOOR_Y } };
function calfStretchPose(lean: number): Pose {
  const base = P({ lean, hipN: lean + 25, knN: 30, hipF: lean - 20, el: 10 });
  return handsTo(reachAll(base, CALF, { legF: { x: 54, y: FLOOR_Y } }), CALF, { x: 126, y: 54 });
}
const calfStretch: Family = {
  id: "calf_stretch",
  movement: "steps one foot back with the heel down and leans into a wall",
  ...CALF,
  duration: 3400,
  keyframes: even(calfStretchPose(15), calfStretchPose(25)),
  scene: [{ kind: "wall", x: 130 }],
  hold: "none",
  cues: ["Hands on a wall, one foot stepped back.", "Keep the back leg straight and the heel pressed down.", "Lean in until you feel the calf stretch, then hold."],
};

export const OTHER: Family[] = [
  crunch,
  sitUp,
  declineCrunch,
  cableCrunch,
  machineCrunch,
  bicycle,
  legRaiseLying,
  vUp,
  deadBug,
  hollowHold,
  legRaiseHanging,
  kneeRaiseHanging,
  toesToBar,
  deadHang,
  plank,
  plankTap,
  sidePlank,
  birdDog,
  abWheel,
  mountainClimber,
  pallof,
  russianTwist,
  woodchopper,
  carry,
  carrySuitcase,
  walk,
  treadmillWalk,
  run,
  treadmillRun,
  highKnees,
  bike,
  rower,
  jumpRope,
  stairs,
  swim,
  skiErg,
  burpee,
  jumpingJacks,
  battleRopes,
  sledPush,
  hipFlexorStretch,
  couchStretch,
  hamstringStretch,
  pigeon,
  lungeRotation,
  deepSquatHold,
  doorwayStretch,
  childsPose,
  catCow,
  openBook,
  calfStretch,
];

void FRONT_STAND;
