import { even, handsTo, jointAt, keys, off, P, reachAll, where, type PoseInput } from "../build";
import { FLOOR_Y } from "../skeleton";
import type { Family, Pose } from "../types";

/** Squats, hinges, lunges, step-ups and leg machines. Side view, facing right, unless noted. */

const STAND = { x: 84, y: FLOOR_Y };
const side = (f: Omit<Family, "view">): Family => ({ view: "side", ...f });

// Arm holds, relative to the torso.
const GOBLET = { sh: 30, el: 140 };
// Bar on the upper back: elbows point down and back, hands at the bar behind the neck (families set elbowBend: "back").
const BACK_BAR = { sh: -20, el: 150 };
const FRONT_RACK = { sh: 75, el: 150 };

const SQUAT_BOTTOM = { lean: 40, hip: 128, kn: 122 };
const squatCues = [
  "Feet about shoulder-width, toes turned out a little.",
  "Brace your middle and keep your chest proud as you sit between your hips.",
  "Let your knees travel in line with your toes; heels stay down.",
  "Go as deep as you can while your back stays neutral, then drive up through the whole foot.",
];

function squatLike(id: string, arms: { sh: number; el: number }, hold: Family["hold"], extra: Partial<Family> = {}, bottom = SQUAT_BOTTOM): Family {
  const top = P({ ...arms });
  const low = P({ ...arms, ...bottom });
  return side({
    id,
    movement: "sits down into a squat and stands back up",
    anchor: "toes",
    at: STAND,
    duration: 2600,
    keyframes: keys([0, top], [0.42, low], [0.52, low]),
    hold,
    cues: squatCues,
    ...extra,
  });
}

const squat = squatLike("squat", GOBLET, "chest");
const squatBar = squatLike("squat_bar", BACK_BAR, "back", { elbowBend: "back", machine: [{ kind: "pad", at: "shoulder", r: 3.5 }] });
const squatFront = squatLike("squat_front", FRONT_RACK, "front", {}, { lean: 22, hip: 112, kn: 128 });

const squatBw: Family = side({
  id: "squat_bw",
  movement: "sits down into a squat with arms reaching forward, then stands up",
  anchor: "toes",
  at: STAND,
  duration: 2600,
  keyframes: keys([0, P({ sh: 10, el: 10 })], [0.42, P({ ...SQUAT_BOTTOM, sh: 85, el: 5 })], [0.52, P({ ...SQUAT_BOTTOM, sh: 85, el: 5 })]),
  hold: "none",
  machine: [{ kind: "handleAt", at: "handN" }],
  cues: squatCues,
});

// Leg press: seated, reclined, pushing a sled along a 45° track.
const LP = { view: "side" as const, anchor: "hip" as const, at: { x: 54, y: 88 }, feet: "relative" as const };
const legPress: Family = {
  id: "leg_press",
  movement: "bends the knees toward the chest, then presses the platform away",
  ...LP,
  duration: 2800,
  keyframes: keys([0, P({ lean: -55, hip: 70, kn: 5, sh: 20, el: 30 })], [0.45, P({ lean: -55, hip: 115, kn: 104, ft: -35, sh: 20, el: 30 })], [0.55, P({ lean: -55, hip: 115, kn: 104, ft: -35, sh: 20, el: 30 })]),
  scene: [
    { kind: "seat", x: 40, y: 92, w: 18, back: { angle: 235, len: 30 } },
    { kind: "plateAt", at: "ankleN", r: 10 },
  ],
  hold: "none",
  cues: [
    "Sit back with your lower back flat against the pad.",
    "Feet hip-width in the middle of the platform.",
    "Lower until your knees bend deeply without your hips curling off the seat.",
    "Press through your heels and stop just short of locking the knees.",
  ],
};

const legPressCalf: Family = {
  id: "leg_press_calf",
  movement: "pushes the platform with the balls of the feet, pointing and flexing the ankles",
  ...LP,
  duration: 1800,
  keyframes: even(P({ lean: -55, hip: 70, kn: 5, ft: -15, sh: 20, el: 30 }), P({ lean: -55, hip: 70, kn: 5, ft: 35, sh: 20, el: 30 })),
  scene: legPress.scene,
  hold: "none",
  cues: [
    "Only the balls of your feet stay on the platform edge.",
    "Keep the knees straight but not locked hard.",
    "Lower the heels for a full stretch, then push all the way up and pause.",
  ],
};

const pistol: Family = side({
  id: "pistol",
  movement: "squats down on one leg with the other leg held out in front",
  anchor: "toes",
  at: STAND,
  duration: 3000,
  keyframes: keys(
    [0, P({ sh: 80, el: 5, hipF: 35, knF: 10, ftF: -40 })],
    [0.45, P({ lean: 42, hipN: 132, knN: 128, hipF: 132, knF: 5, ftF: -40, sh: 95, el: 5 })],
    [0.55, P({ lean: 42, hipN: 132, knN: 128, hipF: 132, knF: 5, ftF: -40, sh: 95, el: 5 })],
  ),
  hold: "none",
  cues: [
    "Reach your arms forward to balance as you sit down on one leg.",
    "Keep the standing knee in line with the toes and the heel down.",
    "Hold the free leg off the floor and go only as low as you control.",
  ],
});

const jumpSquat: Family = side({
  id: "jump_squat",
  movement: "dips into a half squat and jumps straight up, landing softly",
  anchor: "toes",
  at: STAND,
  duration: 1800,
  keyframes: keys(
    [0, P({ sh: 0 })],
    [0.3, P({ lean: 32, hip: 95, kn: 92, sh: -35, el: 10 })],
    [0.5, P({ rise: 12, ft: 35, sh: 150, el: 10 })],
    [0.7, P({ lean: 25, hip: 70, kn: 70, sh: 30, el: 20 })],
  ),
  hold: "none",
  cues: [
    "Dip quickly into a half squat, arms swinging back.",
    "Drive through the floor and swing the arms up as you jump.",
    "Land on the balls of the feet, then heels, bending the knees to soak it up.",
  ],
});

const boxJump: Family = side({
  id: "box_jump",
  movement: "swings the arms, jumps up onto a box, stands tall, then steps down",
  anchor: "toes",
  at: { x: 60, y: FLOOR_Y },
  duration: 3200,
  keyframes: keys(
    [0, P({})],
    [0.18, P({ lean: 35, hip: 95, kn: 92, sh: -35 })],
    [0.34, P({ rise: 22, dx: 14, hip: 80, kn: 100, lean: 20, sh: 120 })],
    [0.46, P({ rise: 18, dx: 28, lean: 30, hip: 80, kn: 80, sh: 40 })],
    [0.6, P({ rise: 18, dx: 28 })],
    [0.8, P({ rise: 8, dx: 12, hipN: 30, knN: 40 })],
  ),
  scene: [{ kind: "box", x: 80, y: FLOOR_Y - 18, w: 40, h: 18 }],
  hold: "none",
  cues: [
    "Stand close to the box and swing the arms back as you dip.",
    "Jump up and land softly with the whole foot on the box, knees over toes.",
    "Stand tall on top, then step down one foot at a time.",
  ],
});

const thruster: Family = side({
  id: "thruster",
  movement: "squats with the weight at the shoulders, then stands and presses it overhead in one move",
  anchor: "toes",
  at: STAND,
  duration: 2800,
  keyframes: keys(
    [0, P({ ...FRONT_RACK })],
    [0.3, P({ ...FRONT_RACK, lean: 22, hip: 112, kn: 128 })],
    [0.55, P({ sh: 175, el: 5 })],
    [0.7, P({ sh: 175, el: 5 })],
  ),
  hold: "hands",
  cues: [
    "Hold the weight at your shoulders with elbows forward.",
    "Squat with your chest up and knees in line with your toes.",
    "Drive up and use that momentum to press the weight straight overhead.",
    "Lower it back to your shoulders under control before the next squat.",
  ],
});

// Hinges.
const DL_BOTTOM = { lean: 51, hip: 121, kn: 95, sh: 51, el: 0 };
const deadlift: Family = side({
  id: "deadlift",
  movement: "hinges down to lift the weight from the floor to standing",
  anchor: "toes",
  at: STAND,
  duration: 3000,
  keyframes: keys([0, P(DL_BOTTOM)], [0.12, P(DL_BOTTOM)], [0.5, P({ el: 0 })], [0.62, P({ el: 0 })]),
  hold: "hands",
  cues: [
    "Stand with the weight over your mid-foot and grip just outside your legs.",
    "Set a long, neutral back with your shoulders slightly ahead of the bar.",
    "Push the floor away and keep the weight close to your legs on the way up.",
    "Finish tall by squeezing your glutes; don't lean back.",
  ],
});

const RDL_BOTTOM = { lean: 75, hip: 90, kn: 23, sh: 75, el: 0 };
const rdl: Family = side({
  id: "rdl",
  movement: "pushes the hips back with soft knees to lower the weight along the legs, then stands",
  anchor: "toes",
  at: STAND,
  duration: 3000,
  keyframes: keys([0, P({ el: 0, kn: 8 })], [0.45, P(RDL_BOTTOM)], [0.55, P(RDL_BOTTOM)]),
  hold: "hands",
  machine: [],
  cues: [
    "Soften your knees a little and keep them there.",
    "Push your hips back and let the weight slide down your thighs.",
    "Keep your back neutral; stop when you feel a strong hamstring stretch.",
    "Drive the hips forward to stand tall.",
  ],
});

const goodMorning: Family = side({
  id: "good_morning",
  movement: "hinges forward at the hips with the bar on the upper back, then stands",
  anchor: "toes",
  at: STAND,
  duration: 3000,
  keyframes: keys([0, P({ ...BACK_BAR, kn: 8 })], [0.45, P({ ...BACK_BAR, lean: 70, hip: 85, kn: 18 })], [0.55, P({ ...BACK_BAR, lean: 70, hip: 85, kn: 18 })]),
  hold: "back",
  elbowBend: "back",
  cues: [
    "Rest the bar on your upper back and brace hard.",
    "Push your hips back with soft knees, keeping your back neutral.",
    "Lower until your torso is close to parallel or you feel your hamstrings, then stand up.",
  ],
});

const singleLegRdl: Family = side({
  id: "single_leg_rdl",
  movement: "hinges forward on one leg while the other leg reaches back, then stands",
  anchor: "toes",
  at: STAND,
  duration: 3200,
  keyframes: keys([0, P({ el: 0, knN: 8 })], [0.45, P({ lean: 75, hipN: 85, knN: 15, hipF: 0, knF: 3, ftF: 40, sh: 75, el: 0 })], [0.55, P({ lean: 75, hipN: 85, knN: 15, hipF: 0, knF: 3, ftF: 40, sh: 75, el: 0 })]),
  hold: "hands",
  cues: [
    "Stand on one leg with a soft knee.",
    "Tip forward from the hip as the free leg reaches straight back.",
    "Keep your hips level and your back neutral.",
    "Squeeze the standing glute to return to tall.",
  ],
});

const pullThrough: Family = side({
  id: "pull_through",
  movement: "hinges forward with the rope between the legs, then drives the hips through to stand",
  anchor: "toes",
  at: STAND,
  duration: 2800,
  keyframes: keys([0, P({ sh: -5, el: 0, kn: 8 })], [0.45, P({ lean: 70, hip: 90, kn: 25, sh: 55, el: 0 })], [0.55, P({ lean: 70, hip: 90, kn: 25, sh: 55, el: 0 })]),
  hold: "hands",
  cableFrom: { x: 24, y: FLOOR_Y - 4 },
  cues: [
    "Face away from a low pulley holding the rope between your legs.",
    "Push the hips back, letting the rope pull your hands through.",
    "Stand up by driving the hips forward and squeezing the glutes; arms just hang on.",
  ],
});

const kbSwing: Family = side({
  id: "kb_swing",
  movement: "hikes the bell back between the legs and snaps the hips forward to swing it to chest height",
  anchor: "toes",
  at: STAND,
  duration: 1800,
  keyframes: keys([0, P({ lean: 65, hip: 82, kn: 25, sh: 40, el: 0 })], [0.45, P({ sh: 90, el: 0 })], [0.55, P({ sh: 85, el: 0 })]),
  hold: "between",
  cues: [
    "It's a hip hinge, not a squat: push the hips back as the bell passes between your legs.",
    "Snap the hips forward and let the bell float; your arms just guide it.",
    "Stand tall at the top with glutes tight and ribs down.",
  ],
});

const powerClean: Family = side({
  id: "power_clean",
  movement: "pulls the bar from the floor, extends hard and catches it on the front of the shoulders",
  anchor: "toes",
  at: STAND,
  duration: 3200,
  keyframes: keys(
    [0, P(DL_BOTTOM)],
    [0.2, P({ lean: 25, hip: 45, kn: 30, sh: 25, el: 0 })],
    [0.32, P({ lean: -5, hip: -5, kn: 0, ft: 25, sh: 30, el: 60, elev: 1 })],
    [0.45, P({ ...FRONT_RACK, lean: 15, hip: 55, kn: 60 })],
    [0.6, P({ ...FRONT_RACK })],
    [0.78, P({ lean: 20, hip: 30, kn: 15, sh: 20, el: 10 })],
  ),
  hold: "hands",
  cues: [
    "Start like a deadlift, bar over mid-foot and back neutral.",
    "Stand up smoothly, then jump through the hips with the bar close.",
    "Pull yourself under, whipping the elbows forward to catch it on your shoulders.",
    "Catch in a quarter squat, then stand.",
  ],
});

const BE = { view: "side" as const, anchor: "ankle" as const, at: { x: 44, y: 103 }, feet: "relative" as const };
const backExtension: Family = {
  id: "back_extension",
  movement: "bends forward over the pad at the hips and raises the body back to a straight line",
  ...BE,
  duration: 2800,
  keyframes: keys([0, P({ lean: 45, hip: 0, kn: 0, ...GOBLET })], [0.45, P({ lean: 145, hip: 100, kn: 0, ...GOBLET })], [0.55, P({ lean: 145, hip: 100, kn: 0, ...GOBLET })]),
  scene: [
    { kind: "bench", x: 48, y: 104, w: 34, angle: 45, legs: false },
    { kind: "pad", at: "ankleN", r: 2.6 },
    { kind: "rails", x: 40, y1: 92, y2: 112 },
  ],
  hold: "chest",
  cues: [
    "Set the pad just below your hip bones so you can fold freely.",
    "Lower with a neutral back, hinging at the hips.",
    "Rise until your body is in a straight line; don't arch past it.",
  ],
};

const reverseHyper: Family = {
  id: "reverse_hyper",
  view: "side",
  movement: "lies face down on a high bench and swings straight legs up to hip height, then lowers",
  anchor: "hip",
  at: { x: 78, y: 70 },
  feet: "relative",
  duration: 2600,
  keyframes: keys([0, P({ lean: 90, hip: 85, kn: 10, sh: 150, el: 20 })], [0.45, P({ lean: 90, hip: 0, kn: 3, sh: 150, el: 20 })], [0.55, P({ lean: 90, hip: 0, kn: 3, sh: 150, el: 20 })]),
  scene: [{ kind: "bench", x: 80, y: 74, w: 40 }],
  hold: "none",
  machine: [{ kind: "pad", at: "ankleN", r: 2.6 }],
  cues: [
    "Lie with your hips at the edge and hold the handles.",
    "Squeeze your glutes to raise the legs until they line up with your body.",
    "Lower slowly without swinging.",
  ],
};

// Lunges and split squats.
const SPLIT = { view: "side" as const, anchor: "toes" as const, at: { x: 104, y: FLOOR_Y } };
function splitPose(depth: number, extra: PoseInput = {}, rearFoot = { x: 62, y: FLOOR_Y - 3 }): Pose {
  // depth 0 = top, 1 = bottom; the front leg bends, the rear foot stays planted on its toes.
  const base = P({ lean: 5 + depth * 5, hipN: 22 + depth * 68, knN: 6 + depth * 88, ftF: 58, el: 5, ...extra });
  return reachAll(base, SPLIT, { legF: rearFoot });
}
const splitCues = [
  "Take a long stance; the back heel stays lifted.",
  "Lower straight down until the back knee nearly touches the floor.",
  "Keep your front knee over your toes and your torso tall.",
  "Push through the front foot to rise.",
];
const splitSquat: Family = {
  id: "split_squat",
  movement: "lowers straight down in a split stance and rises again",
  ...SPLIT,
  duration: 2600,
  keyframes: keys([0, splitPose(0)], [0.45, splitPose(1)], [0.55, splitPose(1)]),
  hold: "hands",
  cues: splitCues,
};

const bulgarian: Family = {
  id: "bulgarian",
  movement: "lowers on the front leg with the back foot raised on a bench, then rises",
  ...SPLIT,
  duration: 2800,
  keyframes: keys([0, splitPose(0, { ftF: 110 }, { x: 64, y: 92 })], [0.45, splitPose(1, { ftF: 110 }, { x: 64, y: 92 })], [0.55, splitPose(1, { ftF: 110 }, { x: 64, y: 92 })]),
  scene: [{ kind: "bench", x: 46, y: 96, w: 22 }],
  hold: "hands",
  cues: [
    "Rest the top of your back foot on a bench behind you.",
    "Drop the back knee toward the floor while the front shin stays fairly upright.",
    "Keep your hips square and drive up through the front heel.",
  ],
};

const lungeStep: Family = {
  id: "lunge",
  movement: "steps one foot back into a lunge, lowers, then steps back to standing",
  ...SPLIT,
  duration: 3000,
  keyframes: keys(
    [0, reachAll(P({ el: 5, knN: 4 }), SPLIT, { legF: { x: 98, y: FLOOR_Y } })],
    [0.25, splitPose(0.2)],
    [0.45, splitPose(1)],
    [0.55, splitPose(1)],
    [0.78, reachAll(P({ el: 5, hipN: 10, knN: 6, hipF: 25, knF: 50 }), SPLIT, {})],
  ),
  hold: "hands",
  cues: [
    "Step back far enough that both knees can bend to about a right angle.",
    "Lower with your torso upright and your front knee over the toes.",
    "Push through the front foot to bring the back leg in.",
  ],
};

const lateralLunge: Family = {
  id: "lateral_lunge",
  view: "front",
  movement: "shifts to one side bending that knee while the other leg stays straight, then returns",
  anchor: "toes",
  at: { x: 60, y: FLOOR_Y - 4.5 },
  duration: 2800,
  keyframes: keys(
    [0, P({ hipN: 25, hipF: 25, kn: 0, sh: 12, el: 60 })],
    [0.45, P({ lean: 5, hipN: 53.5, knN: 87.5, hipF: 45, knF: 0, sh: 20, el: 70 })],
    [0.55, P({ lean: 5, hipN: 53.5, knN: 87.5, hipF: 45, knF: 0, sh: 20, el: 70 })],
  ),
  hold: "chest",
  cues: [
    "Start with a wide stance, toes pointing forward or slightly out.",
    "Sit back into one hip, bending that knee over its toes.",
    "Keep the other leg straight with that foot flat, then push back to centre.",
  ],
};

// Step-up onto a box: the front foot stays on the box.
const SU = { view: "side" as const, anchor: "toes" as const, at: { x: 104, y: FLOOR_Y - 16 } };
const stepUp: Family = {
  id: "step_up",
  movement: "steps up onto a box, stands tall, then steps back down",
  ...SU,
  duration: 3000,
  keyframes: keys(
    [0, reachAll(P({ lean: 15, hipN: 80, knN: 88, el: 5 }), SU, { legF: { x: 72, y: FLOOR_Y } })],
    [0.4, P({ el: 5, hipF: 25, knF: 55 })],
    [0.55, reachAll(P({ el: 5 }), SU, { legF: { x: 94, y: FLOOR_Y - 16 } })],
    [0.75, P({ el: 5, hipF: 20, knF: 45 })],
  ),
  scene: [{ kind: "box", x: 84, y: FLOOR_Y - 16, w: 36, h: 16 }],
  hold: "hands",
  cues: [
    "Plant the whole foot on the box.",
    "Lean slightly forward and drive up through the top leg, not the back foot.",
    "Stand tall at the top, then lower with control.",
  ],
};

// Leg machines.
const SEATED = { view: "side" as const, anchor: "hip" as const, at: { x: 62, y: 88 }, feet: "relative" as const };
const seatScene = { kind: "seat" as const, x: 48, y: 92, w: 22, back: { angle: 195, len: 28 } };
const legExtension: Family = {
  id: "leg_extension",
  movement: "straightens the knees against the pad, then lowers",
  ...SEATED,
  duration: 2400,
  keyframes: keys([0, P({ lean: -12, hip: 78, kn: 90, sh: -10, el: 20 })], [0.45, P({ lean: -12, hip: 78, kn: 3, sh: -10, el: 20 })], [0.55, P({ lean: -12, hip: 78, kn: 3, sh: -10, el: 20 })]),
  scene: [seatScene, { kind: "pad", at: "ankleN" }],
  hold: "none",
  cues: [
    "Line your knees up with the machine's pivot and the pad on your lower shins.",
    "Straighten your legs fully and squeeze the thighs for a moment.",
    "Lower slowly; don't let the weight drop.",
  ],
};

const legCurlSeated: Family = {
  id: "leg_curl_seated",
  movement: "bends the knees to pull the pad down and under, then straightens",
  ...SEATED,
  duration: 2400,
  keyframes: keys([0, P({ lean: -12, hip: 78, kn: 3, sh: -10, el: 20 })], [0.45, P({ lean: -12, hip: 78, kn: 105, sh: -10, el: 20 })], [0.55, P({ lean: -12, hip: 78, kn: 105, sh: -10, el: 20 })]),
  scene: [seatScene, { kind: "pad", at: "ankleN" }, { kind: "pad", at: "kneeN", r: 2.6 }],
  hold: "none",
  cues: [
    "Knees line up with the pivot; the thigh pad holds your legs down.",
    "Curl your heels down and back as far as you can.",
    "Return slowly until the legs are nearly straight.",
  ],
};

const LYING = { view: "side" as const, anchor: "hip" as const, at: { x: 70, y: 88 }, feet: "relative" as const };
const legCurlLying: Family = {
  id: "leg_curl_lying",
  movement: "lies face down and curls the heels toward the glutes, then lowers",
  ...LYING,
  duration: 2400,
  keyframes: keys([0, P({ lean: 90, hip: 0, kn: 3, sh: 150, el: 25, neck: -10 })], [0.45, P({ lean: 90, hip: 0, kn: 115, sh: 150, el: 25, neck: -10 })], [0.55, P({ lean: 90, hip: 0, kn: 115, sh: 150, el: 25, neck: -10 })]),
  scene: [{ kind: "bench", x: 34, y: 93, w: 90 }, { kind: "pad", at: "ankleN" }],
  hold: "none",
  cues: [
    "Lie with your knees just off the bench edge and hips pressed down.",
    "Curl your heels toward your glutes without lifting your hips.",
    "Lower all the way with control.",
  ],
};

const legCurlStanding: Family = side({
  id: "leg_curl_standing",
  movement: "stands on one leg and curls the other heel up behind, then lowers",
  anchor: "toesF",
  feet: "relative",
  at: STAND,
  duration: 2400,
  keyframes: keys([0, P({ lean: 12, hip: 10, kn: 3, sh: 60, el: 30 })], [0.45, P({ lean: 12, hipN: 5, knN: 115, hipF: 10, knF: 3, sh: 60, el: 30 })], [0.55, P({ lean: 12, hipN: 5, knN: 115, hipF: 10, knF: 3, sh: 60, el: 30 })]),
  machine: [{ kind: "pad", at: "ankleN" }, { kind: "handleAt", at: "handN" }],
  hold: "none",
  cues: [
    "Keep the working thigh still and in line with the other.",
    "Curl the heel up behind you, then lower slowly.",
    "Don't arch your back to finish the rep.",
  ],
});

// Kneeling hamstring and quad work.
const KNEEL = { view: "side" as const, anchor: "knee" as const, at: { x: 60, y: FLOOR_Y - 2 }, feet: "relative" as const };
const kneelPose = (lean: number, extra: PoseInput = {}) => P({ lean, hip: 0, kn: 90 - lean, ft: 55, ...extra });
const nordic: Family = {
  id: "nordic",
  movement: "kneels with the ankles held and slowly lowers the body forward, then pulls back up",
  ...KNEEL,
  duration: 3600,
  keyframes: keys([0, kneelPose(0, { sh: 20, el: 60 })], [0.6, kneelPose(65, { sh: 80, el: 60 })], [0.7, kneelPose(65, { sh: 80, el: 60 })]),
  scene: [{ kind: "pad", at: "ankleN" }, { kind: "mat", x: 30, w: 60 }],
  hold: "none",
  cues: [
    "Kneel on a pad with your ankles anchored.",
    "Keep a straight line from knees to head as you lower as slowly as you can.",
    "Catch yourself with your hands if needed and pull back up with the hamstrings.",
  ],
};

const reverseNordic: Family = {
  id: "reverse_nordic",
  movement: "kneels upright and leans back from the knees in a straight line, then returns",
  ...KNEEL,
  duration: 3000,
  keyframes: keys([0, kneelPose(0, { sh: 80, el: 5 })], [0.45, kneelPose(-40, { sh: 80, el: 5 })], [0.55, kneelPose(-40, { sh: 80, el: 5 })]),
  scene: [{ kind: "mat", x: 30, w: 60 }],
  hold: "none",
  cues: [
    "Kneel tall with your hips straight.",
    "Lean back from the knees, keeping hips and shoulders in one line.",
    "Go only as far as you can come back from smoothly.",
  ],
};

const sissySquat: Family = side({
  id: "sissy_squat",
  movement: "rises on the toes and lets the knees travel forward while leaning back, then stands",
  anchor: "toes",
  at: STAND,
  duration: 2800,
  keyframes: keys([0, P({ ft: 20, sh: 60, el: 10 })], [0.45, P({ lean: -35, hip: 0, kn: 105, ft: 40, sh: 80, el: 10 })], [0.55, P({ lean: -35, hip: 0, kn: 105, ft: 40, sh: 80, el: 10 })]),
  hold: "none",
  cues: [
    "Hold something steady and rise onto the balls of your feet.",
    "Push the knees forward while your hips and shoulders stay in a line.",
    "Lower only as far as your knees feel good, then rise.",
  ],
});

const WALL = { x: 82, y: FLOOR_Y };
const wallSit: Family = side({
  id: "wall_sit",
  movement: "holds a seated position with the back against a wall",
  anchor: "toes",
  at: { x: 104, y: FLOOR_Y },
  duration: 3000,
  keyframes: even(P({ hip: 90, kn: 90, el: 5 }), P({ hip: 90, kn: 90, el: 5, elev: 0.4 })),
  scene: [{ kind: "wall", x: WALL.x - 12 }],
  hold: "none",
  cues: [
    "Slide down the wall until your thighs are about level with the floor.",
    "Knees over ankles, back flat against the wall.",
    "Breathe steadily and hold.",
  ],
});

// Calves.
const calfRaise: Family = side({
  id: "calf_raise",
  movement: "rises onto the balls of the feet, pauses, and lowers the heels",
  anchor: "toes",
  at: STAND,
  duration: 1800,
  keyframes: keys([0, P({ el: 5 })], [0.4, P({ ft: 40, el: 5 })], [0.55, P({ ft: 40, el: 5 })]),
  machine: [{ kind: "pad", at: "shoulder", r: 3.5 }],
  hold: "hands",
  cues: [
    "Stand tall with the balls of your feet on the edge or floor.",
    "Rise as high as you can and pause at the top.",
    "Lower the heels slowly for a full stretch.",
  ],
});

const calfRaiseBent: Family = side({
  id: "calf_raise_bent",
  movement: "leans forward at the hips and raises the heels, then lowers",
  anchor: "toes",
  at: STAND,
  duration: 1800,
  keyframes: keys([0, P({ lean: 80, hip: 80, sh: 80, el: 10 })], [0.4, P({ lean: 80, hip: 80, ft: 40, sh: 80, el: 10 })], [0.55, P({ lean: 80, hip: 80, ft: 40, sh: 80, el: 10 })]),
  scene: [{ kind: "box", x: 112, y: 54, w: 14, h: 58 }],
  machine: [{ kind: "pad", at: "hip", r: 3.5 }],
  hold: "none",
  cues: [
    "Hinge forward and support yourself with straight arms.",
    "Rise onto the balls of your feet as high as you can.",
    "Lower the heels slowly below the step for a full stretch.",
  ],
});

const calfRaiseSeated: Family = side({
  id: "calf_raise_seated",
  movement: "sits with the pad on the knees and raises the heels, then lowers",
  anchor: "toes",
  at: { x: 100, y: FLOOR_Y },
  duration: 1800,
  keyframes: keys([0, P({ hip: 90, kn: 90, sh: 30, el: 60 })], [0.4, P({ hip: 90, kn: 90, ft: 40, sh: 30, el: 60 })], [0.55, P({ hip: 90, kn: 90, ft: 40, sh: 30, el: 60 })]),
  scene: [{ kind: "seat", x: 62, y: 96, w: 24 }, { kind: "pad", at: "kneeN" }],
  hold: "none",
  cues: [
    "Sit with the pad snug on your lower thighs and balls of the feet on the plate.",
    "Push your heels up as high as possible and pause.",
    "Lower slowly for a deep stretch.",
  ],
});

// Hip thrusts and bridges: shoulders stay on the bench (or floor), feet planted.
const HT = { view: "side" as const, anchor: "shoulder" as const, at: { x: 50, y: 86 } };
const htFoot = { x: 100, y: FLOOR_Y };
function thrustPose(lean: number, hold: boolean, extra: PoseInput = {}, anchorAt = HT, foot = htFoot): Pose {
  let p = P({ lean, neck: 25, ...extra });
  p = reachAll(p, anchorAt, { legN: foot, ...(extra.hipF === undefined ? { legF: foot } : {}) });
  if (hold) p = handsTo(p, anchorAt, off(jointAt(p, anchorAt, "hip"), 2, -5));
  else p = { ...p, shN: 10, shF: 10, elN: 10, elF: 10 };
  return p;
}
const hipThrust: Family = {
  id: "hip_thrust",
  movement: "rests the upper back on a bench and drives the hips up until the body is level, then lowers",
  ...HT,
  duration: 2600,
  keyframes: keys([0, thrustPose(-50, true)], [0.45, thrustPose(-88, true)], [0.55, thrustPose(-88, true)]),
  scene: [{ kind: "bench", x: 20, y: 92, w: 32 }],
  machine: [{ kind: "pad", at: "hip", r: 3.5 }],
  hold: "hips",
  cues: [
    "Upper back on the bench edge, feet flat and about hip-width.",
    "Tuck your chin and keep your ribs down.",
    "Drive through your heels until hips are level with knees and shoulders; squeeze.",
    "Lower under control without arching.",
  ],
};

const GB = { view: "side" as const, anchor: "shoulder" as const, at: { x: 40, y: 108 } };
const gbFoot = { x: 82, y: FLOOR_Y };
const gluteBridge: Family = {
  id: "glute_bridge",
  movement: "lies on the back with knees bent and lifts the hips, then lowers",
  ...GB,
  duration: 2400,
  keyframes: keys([0, thrustPose(-90, false, {}, GB, gbFoot)], [0.45, thrustPose(-116, false, {}, GB, gbFoot)], [0.55, thrustPose(-116, false, {}, GB, gbFoot)]),
  hold: "hips",
  cues: [
    "Lie on your back with feet flat, close to your glutes.",
    "Press your heels down and lift the hips into a straight line from knees to shoulders.",
    "Squeeze at the top, then lower slowly.",
  ],
};

const gluteBridgeSingle: Family = {
  ...gluteBridge,
  id: "glute_bridge_single",
  movement: "lies on the back and lifts the hips on one leg with the other leg straight, then lowers",
  keyframes: keys(
    [0, thrustPose(-90, false, { hipF: 60, knF: 5, ftF: -144 }, GB, gbFoot)],
    [0.45, thrustPose(-116, false, { hipF: 30, knF: 5, ftF: -144 }, GB, gbFoot)],
    [0.55, thrustPose(-116, false, { hipF: 30, knF: 5, ftF: -144 }, GB, gbFoot)],
  ),
  cues: [
    "Lift one foot and keep that leg straight.",
    "Drive through the planted heel to raise the hips; keep them level.",
    "Lower slowly and repeat before switching legs.",
  ],
};

// Hip abduction (front view).
const abductSeated: Family = {
  id: "abduct_seated",
  view: "front",
  movement: "sits and pushes the knees apart against the pads, then brings them back",
  anchor: "hip",
  at: { x: 80, y: 80 },
  // Thighs point at the viewer (foreshortened); knee bend equals hip angle so the shins stay upright as the knees part.
  thighScale: 0.6,
  duration: 2200,
  keyframes: keys([0, P({ hip: 10, kn: 10, sh: 12, el: 10 })], [0.45, P({ hip: 45, kn: 45, sh: 12, el: 10 })], [0.55, P({ hip: 45, kn: 45, sh: 12, el: 10 })]),
  scene: [{ kind: "box", x: 64, y: 82, w: 32, h: 4 }, { kind: "pad", at: "kneeN", r: 4.5 }, { kind: "pad", at: "kneeF", r: 4.5 }],
  hold: "none",
  cues: [
    "Sit tall with your back against the pad.",
    "Push your knees out as far as you can and pause.",
    "Bring them back slowly; don't let the plates touch.",
  ],
};

const abductStanding: Family = {
  id: "abduct_standing",
  view: "front",
  movement: "stands on one leg and lifts the other leg out to the side, then lowers",
  anchor: "toes",
  at: { x: 76, y: FLOOR_Y - 1 },
  duration: 2200,
  keyframes: keys([0, P({ hipN: 2, hipF: 2, kn: 0, sh: 10, shN: 30, elN: 20 })], [0.45, P({ hipN: 40, hipF: 2, kn: 0, sh: 10, shN: 30, elN: 20, lean: -4 })], [0.55, P({ hipN: 40, hipF: 2, kn: 0, sh: 10, shN: 30, elN: 20, lean: -4 })]),
  cableFrom: { x: 40, y: FLOOR_Y - 4 },
  cableTo: "ankleN",
  hold: "none",
  cues: [
    "Stand tall and hold on for balance.",
    "Lift the leg out to the side without leaning your body away.",
    "Lower slowly with the toes pointing forward.",
  ],
};

const abductSideLying: Family = {
  id: "abduct_side_lying",
  view: "front",
  movement: "lies on one side and lifts the top leg, then lowers",
  anchor: "hip",
  at: { x: 90, y: 102 },
  duration: 2200,
  keyframes: keys([0, P({ lean: 90, hipN: 0, hipF: 0, kn: 0, shN: 170, elN: 120, shF: 10, elF: 0 })], [0.45, P({ lean: 90, hipN: 0, hipF: 40, kn: 0, shN: 170, elN: 120, shF: 10, elF: 0 })], [0.55, P({ lean: 90, hipN: 0, hipF: 40, kn: 0, shN: 170, elN: 120, shF: 10, elF: 0 })]),
  hold: "none",
  cues: [
    "Lie on your side in a straight line, head resting on your arm.",
    "Lift the top leg with the toes pointing forward.",
    "Lower slowly without rolling back.",
  ],
};

// Glute kickbacks.
const kickback: Family = side({
  id: "glute_kickback",
  movement: "leans slightly forward and pushes one leg back behind the body, then returns",
  anchor: "toesF",
  at: { x: 84, y: FLOOR_Y },
  duration: 2200,
  keyframes: keys([0, P({ lean: 25, hipN: 30, knN: 15, hipF: 25, knF: 8, sh: 70, el: 20 })], [0.45, P({ lean: 25, hipN: -20, knN: 8, ftN: 30, hipF: 25, knF: 8, sh: 70, el: 20 })], [0.55, P({ lean: 25, hipN: -20, knN: 8, ftN: 30, hipF: 25, knF: 8, sh: 70, el: 20 })]),
  cableFrom: { x: 140, y: FLOOR_Y - 4 },
  cableTo: "ankleN",
  machine: [{ kind: "pad", at: "ankleN" }, { kind: "handleAt", at: "handN" }],
  hold: "none",
  cues: [
    "Brace with a slight forward lean and a neutral back.",
    "Drive the leg back by squeezing the glute, not by arching your lower back.",
    "Return with control.",
  ],
});

const QUAD = { view: "side" as const, anchor: "knee" as const, at: { x: 62, y: FLOOR_Y - 2 }, feet: "relative" as const };
function quadruped(extra: PoseInput = {}, lean = 70): Pose {
  const base = P({ lean, hip: lean, kn: 90, ft: 50, ...extra });
  const shoulder = jointAt(base, QUAD, "shoulder");
  const free = (extra.shN !== undefined ? {} : { armN: { x: shoulder.x + 2, y: FLOOR_Y - 2 } }) as Record<string, { x: number; y: number }>;
  return reachAll(base, QUAD, { ...free, ...(extra.shF !== undefined ? {} : { armF: { x: shoulder.x + 2, y: FLOOR_Y - 2 } }) });
}
const donkeyKick: Family = {
  id: "donkey_kick",
  movement: "on hands and knees, lifts one bent leg until the thigh is level with the back, then lowers",
  ...QUAD,
  anchor: "kneeF",
  duration: 2200,
  keyframes: keys([0, quadruped()], [0.45, quadruped({ hipN: -5, knN: 90 })], [0.55, quadruped({ hipN: -5, knN: 90 })]),
  hold: "none",
  cues: [
    "Hands under shoulders, knees under hips, back neutral.",
    "Keep the knee bent and press the sole of your foot toward the ceiling.",
    "Stop when the thigh lines up with your back; don't arch.",
  ],
};

export const LOWER: Family[] = [
  squat,
  squatBar,
  squatFront,
  squatBw,
  legPress,
  legPressCalf,
  pistol,
  jumpSquat,
  boxJump,
  thruster,
  deadlift,
  rdl,
  goodMorning,
  singleLegRdl,
  pullThrough,
  kbSwing,
  powerClean,
  backExtension,
  reverseHyper,
  splitSquat,
  bulgarian,
  lungeStep,
  lateralLunge,
  stepUp,
  legExtension,
  legCurlSeated,
  legCurlLying,
  legCurlStanding,
  nordic,
  reverseNordic,
  sissySquat,
  wallSit,
  calfRaise,
  calfRaiseBent,
  calfRaiseSeated,
  hipThrust,
  gluteBridge,
  gluteBridgeSingle,
  abductSeated,
  abductStanding,
  abductSideLying,
  kickback,
  donkeyKick,
];

export { QUAD, quadruped, KNEEL, STAND, side, GOBLET, FRONT_RACK, BACK_BAR, where };
