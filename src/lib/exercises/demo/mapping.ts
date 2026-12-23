import raw from "@/data/exercises.json";
import { familyOf } from "./engine";
import { FAMILIES } from "./families";
import type { DemoSpec, Equipment, FamilyId } from "./types";

/**
 * Picks the animated demo for an exercise: a motion family plus the gear its equipment adds. Library exercises and
 * custom ones go through the same steps: a slug override, then name rules (most specific first), then the movement
 * pattern, then the main muscle with the equipment and tracking type (for screens that don't load the pattern), then a
 * plain ready stance as the last resort.
 */

export interface DemoInput {
  slug?: string;
  name: string;
  pattern?: string | null;
  equipment: string;
  mechanic?: string | null;
  /** Main muscle (exercises.primary_muscle); used when neither the name nor the pattern decides. */
  primaryMuscle?: string | null;
  /** Other muscles worked (exercises.secondary_muscles); tinted softly on the figure. */
  secondaryMuscles?: readonly string[] | null;
  /** How the exercise is measured (exercises.tracking_type): timed and distance exercises get matching movements. */
  trackingType?: string | null;
}

const EQUIPMENT: readonly Equipment[] = ["barbell", "dumbbell", "machine", "cable", "bodyweight", "kettlebell", "smith_machine", "trap_bar", "band"];
const asEquipment = (e: string): Equipment => ((EQUIPMENT as readonly string[]).includes(e) ? (e as Equipment) : "bodyweight");

/** Library slugs whose name rules would pick the wrong movement. */
export const DEMO_OVERRIDES: Readonly<Record<string, FamilyId>> = {
  "weighted-back-extension": "back_extension",
  "landmine-one-arm-row": "row_one_arm",
  "dumbbell-bent-over-row": "row",
  "close-grip-bench-press": "bench_press",
  "dumbbell-pullover": "pullover",
  "assisted-dip": "dip",
  "single-leg-press": "leg_press",
  "power-clean": "power_clean",
  "box-squat": "squat_bar",
  "pause-back-squat": "squat_bar",
  "safety-bar-squat": "squat_bar",
  // "machine" in these names means the Smith machine, not a seated machine.
  "smith-machine-row": "row",
  "smith-machine-incline-press": "incline_press",
};

type Rule = [RegExp, FamilyId | ((e: Equipment) => FamilyId)];

const squatFor = (e: Equipment): FamilyId =>
  e === "barbell" || e === "smith_machine" || e === "machine" || e === "trap_bar" ? "squat_bar" : e === "bodyweight" ? "squat_bw" : "squat";

/** Name rules, tested in order on the lower-case name. */
const RULES: Rule[] = [
  // Cardio and mobility first: their names contain words like "row", "walk" or "squat".
  [/rowing machine|\brower\b|row erg/, "rower"],
  [/treadmill run/, "treadmill_run"],
  [/treadmill/, "treadmill_walk"],
  [/jump(ing)? rope|skipping/, "jump_rope"],
  [/jumping jack|star jump/, "jumping_jacks"],
  [/battle rope/, "battle_ropes"],
  [/high knee/, "high_knees"],
  [/burpee/, "burpee"],
  [/\bski\b|ski erg/, "ski_erg"],
  [/swim/, "swim"],
  [/stair|step ?mill/, "stairs"],
  [/elliptical|cross ?trainer/, "walk"],
  [/\bcycl|\bbike\b|\bspin/, "bike"],
  [/\brun\b|running|jog|sprint/, "run"],
  [/walk(?!ing lunge)|hik(e|ing)/, "walk"],
  [/hip flexor/, "hip_flexor_stretch"],
  [/couch stretch/, "couch_stretch"],
  [/hamstring stretch|toe touch/, "hamstring_stretch"],
  [/pigeon/, "pigeon"],
  [/lunge with rotation|lunge (and )?twist|world'?s greatest/, "lunge_rotation"],
  [/deep squat (hold|stretch)|squat hold/, "deep_squat_hold"],
  [/chest stretch|doorway/, "doorway_stretch"],
  [/child'?s pose/, "childs_pose"],
  [/cat.?cow/, "cat_cow"],
  [/open book|thoracic rotation/, "open_book"],
  [/calf stretch/, "calf_stretch"],
  // Calves.
  [/leg press calf|calf (raise|press) on (the )?leg press/, "leg_press_calf"],
  [/seated calf/, "calf_raise_seated"],
  [/donkey calf/, "calf_raise_bent"],
  [/calf (raise|press)/, "calf_raise"],
  // Squat family.
  [/leg press/, "leg_press"],
  [/belt squat/, "squat_bw"],
  [/hack squat|pendulum squat/, "squat_bar"],
  [/pistol/, "pistol"],
  [/jump squat|squat jump/, "jump_squat"],
  [/box jump/, "box_jump"],
  [/thruster/, "thruster"],
  [/front squat/, "squat_front"],
  [/goblet/, "squat"],
  [/sissy/, "sissy_squat"],
  [/wall sit/, "wall_sit"],
  [/cossack|lateral lunge|side lunge/, "lateral_lunge"],
  [/bulgarian|rear.?foot elevated/, "bulgarian"],
  [/split squat/, "split_squat"],
  [/lunge/, "lunge"],
  [/step.?up/, "step_up"],
  [/squat/, squatFor],
  // Hinges.
  [/single.?leg (romanian|rdl|deadlift)/, "single_leg_rdl"],
  [/romanian|\brdl\b|stiff.?leg/, "rdl"],
  [/good morning/, "good_morning"],
  [/pull.?through/, "pull_through"],
  [/swing/, "kb_swing"],
  [/clean and (press|jerk)/, "overhead_press"],
  [/\bclean\b/, "power_clean"],
  [/reverse hyper/, "reverse_hyper"],
  [/back extension|hyperextension/, "back_extension"],
  [/deadlift|rack pull/, "deadlift"],
  // Glutes and hips.
  [/hip thrust/, "hip_thrust"],
  [/single.?leg (glute )?bridge/, "glute_bridge_single"],
  [/bridge/, "glute_bridge"],
  [/side.?lying.*abduction/, "abduct_side_lying"],
  [/abduction machine|seated.*abduction|machine.*abduction/, "abduct_seated"],
  [/abduction/, "abduct_standing"],
  [/donkey kick/, "donkey_kick"],
  [/tricep.*kickback|kickback.*tricep/, "triceps_kickback"],
  [/kickback/, "glute_kickback"],
  // Leg machines and knee work.
  [/leg extension/, "leg_extension"],
  [/seated leg curl/, "leg_curl_seated"],
  [/standing leg curl/, "leg_curl_standing"],
  [/leg curl/, "leg_curl_lying"],
  [/reverse nordic/, "reverse_nordic"],
  [/nordic|glute.?ham/, "nordic"],
  // Pressing.
  [/arnold/, "arnold_press"],
  [/push press/, "push_press"],
  [/landmine press/, "landmine_press"],
  [/pike push.?up/, "pike_push_up"],
  [/handstand push.?up/, "handstand_push_up"],
  [/(seated|machine|smith).*(shoulder|overhead|military) press/, "seated_press"],
  [/overhead press|shoulder press|military press/, "overhead_press"],
  [/floor press/, "floor_press"],
  [/incline.*machine.*press|incline machine/, "machine_press_incline"],
  [/chest press/, "machine_press"],
  [/incline.*(press|bench)/, "incline_press"],
  [/decline.*(press|bench)/, "decline_press"],
  [/bench press/, "bench_press"],
  [/incline push.?up/, "push_up_incline"],
  [/decline push.?up/, "push_up_decline"],
  [/knee push.?up/, "push_up_knee"],
  [/push.?up/, "push_up"],
  [/bench dip/, "bench_dip"],
  [/\bdips?\b/, "dip"],
  // Pulling.
  [/renegade|plank row/, "plank_row"],
  [/inverted row|body ?weight row|ring row/, "inverted_row"],
  [/seal row/, "seal_row"],
  [/chest.?supported/, "chest_supported_row"],
  [/upright row/, "upright_row"],
  [/seated.*row|cable row|machine row/, "seated_row"],
  [/(one|single).?arm.*row/, "row_one_arm"],
  [/\brow\b/, "row"],
  [/straight.?arm/, "straight_arm_pulldown"],
  [/pull.?down/, "pulldown"],
  [/negative pull|negative chin/, "pull_up_negative"],
  [/pull.?up|chin.?up/, "pull_up"],
  [/dead hang|bar hang/, "dead_hang"],
  // Shoulders and chest isolation.
  [/face pull/, "face_pull"],
  [/shrug/, "shrug"],
  [/reverse pec deck|reverse fly machine/, "reverse_fly_machine"],
  [/rear delt|reverse fly/, "rear_delt_fly"],
  [/pullover/, "pullover"],
  [/pec deck|\bfly\b|\bflye\b|crossover/, "fly"],
  [/y.?raise/, "y_raise"],
  [/lateral raise|side raise/, "lateral_raise"],
  [/front raise/, "front_raise"],
  // Arms.
  [/wrist curl/, "wrist_curl"],
  [/preacher/, "preacher_curl"],
  [/spider curl/, "spider_curl"],
  [/concentration/, "concentration_curl"],
  [/incline.*curl/, "incline_curl"],
  [/behind.?the.?body/, "curl_behind"],
  [/skull|lying tricep/, "skull_crusher"],
  [/overhead.*extension/, (e) => (e === "cable" ? "overhead_extension_cable" : "overhead_extension")],
  [/push.?down|tricep.*extension machine|machine tricep/, "pushdown"],
  [/curl/, "curl"],
  // Core.
  [/cable crunch|kneeling crunch/, "cable_crunch"],
  [/machine crunch|ab crunch machine/, "machine_crunch"],
  [/decline crunch|decline sit/, "decline_crunch"],
  [/bicycle/, "bicycle_crunch"],
  [/sit.?up/, "sit_up"],
  [/crunch/, "crunch"],
  [/hanging leg raise/, "leg_raise_hanging"],
  [/knee raise|knee tuck/, "knee_raise_hanging"],
  [/toes.?to.?bar/, "toes_to_bar"],
  [/leg raise/, "leg_raise_lying"],
  [/\bv.?up/, "v_up"],
  [/dead bug/, "dead_bug"],
  [/hollow/, "hollow_hold"],
  [/side plank/, "side_plank"],
  [/shoulder tap/, "plank_tap"],
  [/plank/, "plank"],
  [/bird.?dog/, "bird_dog"],
  [/ab wheel|rollout|roll.?out/, "ab_wheel"],
  [/mountain climber/, "mountain_climber"],
  [/pallof/, "pallof_press"],
  [/russian twist/, "russian_twist"],
  [/wood.?chop/, "woodchopper"],
  // Carries.
  [/sled/, "sled_push"],
  [/suitcase/, "carry_suitcase"],
  [/carry|farmer/, "carry"],
];

/** What a bare movement pattern most often means, when no name rule matched. */
function patternDefault(pattern: string, e: Equipment): FamilyId | null {
  switch (pattern) {
    case "squat":
      return squatFor(e);
    case "hinge":
      return "deadlift";
    case "lunge":
      return "split_squat";
    case "horizontal_push":
      return e === "machine" ? "machine_press" : e === "bodyweight" ? "push_up" : "bench_press";
    case "vertical_push":
      return e === "machine" || e === "smith_machine" ? "seated_press" : "overhead_press";
    case "horizontal_pull":
      return e === "cable" || e === "machine" ? "seated_row" : e === "bodyweight" ? "inverted_row" : "row";
    case "vertical_pull":
      return e === "bodyweight" ? "pull_up" : "pulldown";
    case "quad_iso":
      return "leg_extension";
    case "hamstring_iso":
      return e === "bodyweight" ? "nordic" : "leg_curl_lying";
    case "calf":
      return "calf_raise";
    case "glute":
      return e === "cable" ? "glute_kickback" : "hip_thrust";
    case "chest_iso":
      return "fly";
    case "lateral_delt":
      return "lateral_raise";
    case "rear_delt":
      return "rear_delt_fly";
    case "biceps":
      return "curl";
    case "triceps":
      return e === "cable" || e === "machine" ? "pushdown" : "overhead_extension";
    case "core":
      return "crunch";
    case "carry":
      return "carry";
    case "cardio":
      return "run";
    case "mobility":
      return "hamstring_stretch";
    default:
      return null;
  }
}

/**
 * A sensible movement from what every exercise row has: tracking type first for timed and distance work, then main
 * muscle plus equipment. Null when neither says anything (an unknown muscle on a weight-and-reps exercise).
 */
export function muscleDefault(muscle: string | null | undefined, e: Equipment, tracking?: string | null): FamilyId | null {
  const machine = e === "machine" || e === "smith_machine";
  if (tracking === "distance_duration") return machine ? "bike" : "run";
  if (tracking === "weight_distance") return machine ? "sled_push" : "carry";
  if (tracking === "duration") {
    switch (muscle) {
      case "quads":
      case "glutes":
        return "wall_sit";
      case "lats":
      case "back":
      case "forearms":
        return "dead_hang";
      case "cardio":
        return machine ? "bike" : "jumping_jacks";
      case "hamstrings":
        return "hamstring_stretch";
      default:
        return "plank";
    }
  }
  switch (muscle) {
    case "chest":
      return machine ? "machine_press" : e === "bodyweight" ? "push_up" : e === "cable" || e === "band" ? "fly" : "bench_press";
    case "back":
      return e === "cable" || machine ? "seated_row" : e === "bodyweight" ? "inverted_row" : "row";
    case "lats":
      return e === "bodyweight" ? "pull_up" : "pulldown";
    case "shoulders":
      return machine ? "seated_press" : e === "cable" || e === "band" ? "lateral_raise" : "overhead_press";
    case "rear_delts":
      return machine ? "reverse_fly_machine" : e === "cable" || e === "band" ? "face_pull" : "rear_delt_fly";
    case "traps":
      return "shrug";
    case "quads":
      return e === "machine" ? "leg_press" : squatFor(e);
    case "hamstrings":
      return e === "machine" ? "leg_curl_lying" : e === "bodyweight" ? "nordic" : "rdl";
    case "glutes":
      return e === "cable" || e === "band" ? "glute_kickback" : "hip_thrust";
    case "calves":
      return "calf_raise";
    case "biceps":
      return "curl";
    case "triceps":
      return e === "cable" || machine || e === "band" ? "pushdown" : e === "bodyweight" ? "dip" : "overhead_extension";
    case "forearms":
      return "wrist_curl";
    case "abs":
      return e === "cable" ? "cable_crunch" : machine ? "machine_crunch" : "crunch";
    case "lower_back":
      return "back_extension";
    case "cardio":
      return machine ? "bike" : "run";
    default:
      return null;
  }
}

/** The demo for any exercise, library or custom. */
export function demoForExercise(ex: DemoInput): DemoSpec {
  const equipment = asEquipment(ex.equipment);
  const lib = ex.slug ? LIBRARY_DEMOS.get(ex.slug) : undefined;
  if (lib) return lib;
  return withMuscle(resolve(ex, equipment), ex.primaryMuscle, ex.secondaryMuscles);
}

/** Adds the worked muscle (tinted on the figure) when there is one. */
function withMuscle(spec: DemoSpec, muscle: string | null | undefined, others?: readonly string[] | null): DemoSpec {
  const out: DemoSpec = muscle ? { ...spec, muscle } : spec;
  return others && others.length ? { ...out, otherMuscles: others } : out;
}

function resolve(ex: DemoInput, equipment: Equipment): DemoSpec {
  const override = ex.slug ? DEMO_OVERRIDES[ex.slug] : undefined;
  if (override && FAMILIES[override]) return { family: override, equipment, source: "override" };
  const name = ex.name.toLowerCase().replace(/[-_]/g, " ");
  for (const [re, pick] of RULES) {
    if (re.test(name)) return { family: typeof pick === "function" ? pick(equipment) : pick, equipment, source: "rule" };
  }
  const byPattern = ex.pattern ? patternDefault(ex.pattern, equipment) : null;
  if (byPattern) return { family: byPattern, equipment, source: "pattern" };
  const byMuscle = muscleDefault(ex.primaryMuscle, equipment, ex.trackingType);
  if (byMuscle) return { family: byMuscle, equipment, source: "muscle" };
  return { family: "stance", equipment, source: "fallback" };
}

type LibraryRow = { slug: string; name: string; pattern: string; equipment: string; mechanic: string; primaryMuscle?: string; secondaryMuscles?: string[] };
const LIBRARY_DEMOS: ReadonlyMap<string, DemoSpec> = new Map(
  (raw as LibraryRow[]).map((e) => [e.slug, withMuscle(resolve(e, asEquipment(e.equipment)), e.primaryMuscle, e.secondaryMuscles)] as const),
);

/** The demo for a library exercise, or null for a slug that isn't in the library. */
export function demoForSlug(slug: string): DemoSpec | null {
  return LIBRARY_DEMOS.get(slug) ?? null;
}

/** Library slugs allowed to use the plain ready stance (none today). */
export const FALLBACK_ALLOWED: ReadonlySet<string> = new Set();

/** Library slugs whose demo comes from their movement pattern alone (the pattern's usual movement fits them). */
export const PATTERN_DEFAULT_ALLOWED: ReadonlySet<string> = new Set([]);

/** Accessible name for the animated picture. */
export function demoAriaLabel(name: string, spec: Pick<DemoSpec, "family">): string {
  return `Animated demo of ${name}: a figure ${familyOf(spec).movement}.`;
}

/** Form cues for the movement, in our own words. */
export function demoCues(spec: Pick<DemoSpec, "family">): readonly string[] {
  return familyOf(spec).cues;
}
