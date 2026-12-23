import { describe, expect, it } from "vitest";
import raw from "@/data/exercises.json";
import { FAMILIES } from "./families";
import { MUSCLES, EQUIPMENT } from "@/lib/training/library";
import { TRACKING_TYPES } from "@/lib/workouts/tracking";
import { demoAriaLabel, demoCues, demoForExercise, demoForSlug, FALLBACK_ALLOWED, muscleDefault, PATTERN_DEFAULT_ALLOWED } from "./mapping";

const LIBRARY = raw as { slug: string; name: string; pattern: string; equipment: string; mechanic: string }[];

describe("every library exercise has a demo", () => {
  it.each(LIBRARY.map((e) => [e.slug, e] as const))("%s resolves to a real family", (_slug, e) => {
    const spec = demoForSlug(e.slug);
    expect(spec).not.toBeNull();
    expect(FAMILIES[spec!.family]).toBeDefined();
    expect(spec!.equipment).toBe(e.equipment);
  });

  it("uses the last-resort fallback only for the listed slugs", () => {
    const fallback = LIBRARY.filter((e) => demoForSlug(e.slug)!.source === "fallback").map((e) => e.slug);
    expect(fallback.sort()).toEqual([...FALLBACK_ALLOWED].sort());
  });

  it("uses a bare pattern default only for the listed slugs (everything else matched a name rule or override)", () => {
    const viaPattern = LIBRARY.filter((e) => demoForSlug(e.slug)!.source === "pattern").map((e) => e.slug);
    expect(viaPattern.sort()).toEqual([...PATTERN_DEFAULT_ALLOWED].sort());
  });

  it("gives most families at least one library exercise", () => {
    const used = new Set(LIBRARY.map((e) => demoForSlug(e.slug)!.family));
    expect(used.size).toBeGreaterThan(110);
  });
});

describe("tricky exercises get the right movement", () => {
  const cases: [string, string][] = [
    ["barbell-back-squat", "squat_bar"],
    ["goblet-squat", "squat"],
    ["front-squat", "squat_front"],
    ["bodyweight-squat", "squat_bw"],
    ["leg-press", "leg_press"],
    ["single-leg-press", "leg_press"],
    ["hack-squat", "squat_bar"],
    ["box-jump", "box_jump"],
    ["jump-squat", "jump_squat"],
    ["dumbbell-thruster", "thruster"],
    ["barbell-thruster", "thruster"],
    ["pistol-squat", "pistol"],
    ["kettlebell-swing", "kb_swing"],
    ["power-clean", "power_clean"],
    ["back-extension", "back_extension"],
    ["weighted-back-extension", "back_extension"],
    ["romanian-deadlift", "rdl"],
    ["single-leg-romanian-deadlift", "single_leg_rdl"],
    ["conventional-deadlift", "deadlift"],
    ["rack-pull", "deadlift"],
    ["good-morning", "good_morning"],
    ["cable-pull-through", "pull_through"],
    ["bulgarian-split-squat", "bulgarian"],
    ["dumbbell-lateral-lunge", "lateral_lunge"],
    ["cossack-squat", "lateral_lunge"],
    ["step-up", "step_up"],
    ["chest-dip", "dip"],
    ["weighted-dip", "dip"],
    ["assisted-dip", "dip"],
    ["bench-dip", "bench_dip"],
    ["close-grip-bench-press", "bench_press"],
    ["dumbbell-floor-press", "floor_press"],
    ["incline-machine-press", "machine_press_incline"],
    ["machine-chest-press", "machine_press"],
    ["incline-dumbbell-press", "incline_press"],
    ["decline-barbell-bench-press", "decline_press"],
    ["knee-push-up", "push_up_knee"],
    ["incline-push-up", "push_up_incline"],
    ["decline-push-up", "push_up_decline"],
    ["pike-push-up", "pike_push_up"],
    ["handstand-push-up", "handstand_push_up"],
    ["seated-dumbbell-shoulder-press", "seated_press"],
    ["machine-shoulder-press", "seated_press"],
    ["overhead-press", "overhead_press"],
    ["kettlebell-clean-and-press", "overhead_press"],
    ["arnold-press", "arnold_press"],
    ["push-press", "push_press"],
    ["landmine-press", "landmine_press"],
    ["straight-arm-pulldown", "straight_arm_pulldown"],
    ["lat-pulldown", "pulldown"],
    ["negative-pull-up", "pull_up_negative"],
    ["assisted-chin-up", "pull_up"],
    ["inverted-row", "inverted_row"],
    ["renegade-row", "plank_row"],
    ["seal-row", "seal_row"],
    ["chest-supported-row", "chest_supported_row"],
    ["one-arm-dumbbell-row", "row_one_arm"],
    ["seated-cable-row", "seated_row"],
    ["barbell-row", "row"],
    ["smith-machine-row", "row"],
    ["smith-machine-incline-press", "incline_press"],
    ["chest-supported-machine-row", "chest_supported_row"],
    ["dumbbell-walking-lunge", "lunge"],
    ["incline-dumbbell-curl", "incline_curl"],
    ["dumbbell-upright-row", "upright_row"],
    ["cable-upright-row", "upright_row"],
    ["barbell-shrug", "shrug"],
    ["trap-bar-shrug", "shrug"],
    ["face-pull", "face_pull"],
    ["reverse-pec-deck", "reverse_fly_machine"],
    ["bent-over-rear-delt-raise", "rear_delt_fly"],
    ["cable-y-raise", "y_raise"],
    ["dumbbell-front-raise", "front_raise"],
    ["hip-abduction-machine", "abduct_seated"],
    ["cable-hip-abduction", "abduct_standing"],
    ["side-lying-hip-abduction", "abduct_side_lying"],
    ["cable-kickback", "glute_kickback"],
    ["glute-kickback-machine", "glute_kickback"],
    ["donkey-kick", "donkey_kick"],
    ["reverse-hyperextension", "reverse_hyper"],
    ["dumbbell-pullover", "pullover"],
    ["pec-deck", "fly"],
    ["wrist-curl", "wrist_curl"],
    ["reverse-wrist-curl", "wrist_curl"],
    ["preacher-curl", "preacher_curl"],
    ["behind-the-body-cable-curl", "curl_behind"],
    ["dumbbell-triceps-kickback", "triceps_kickback"],
    ["skull-crusher", "skull_crusher"],
    ["overhead-cable-extension", "overhead_extension_cable"],
    ["dumbbell-overhead-extension", "overhead_extension"],
    ["machine-triceps-extension", "pushdown"],
    ["wall-sit", "wall_sit"],
    ["sissy-squat", "sissy_squat"],
    ["reverse-nordic", "reverse_nordic"],
    ["nordic-curl", "nordic"],
    ["glute-ham-raise", "nordic"],
    ["seated-leg-curl", "leg_curl_seated"],
    ["standing-leg-curl", "leg_curl_standing"],
    ["dumbbell-leg-curl", "leg_curl_lying"],
    ["donkey-calf-raise", "calf_raise_bent"],
    ["seated-calf-raise", "calf_raise_seated"],
    ["leg-press-calf-raise", "leg_press_calf"],
    ["dead-hang", "dead_hang"],
    ["weighted-sled-push", "sled_push"],
    ["suitcase-carry", "carry_suitcase"],
    ["hanging-knee-raise", "knee_raise_hanging"],
    ["hanging-leg-raise", "leg_raise_hanging"],
    ["toes-to-bar", "toes_to_bar"],
    ["cable-crunch", "cable_crunch"],
    ["plank-shoulder-tap", "plank_tap"],
    ["side-plank", "side_plank"],
    ["ab-wheel-rollout", "ab_wheel"],
    ["pallof-press", "pallof_press"],
    ["cable-woodchopper", "woodchopper"],
    ["rowing-machine", "rower"],
    ["treadmill-run", "treadmill_run"],
    ["outdoor-cycling", "bike"],
    ["air-bike", "bike"],
    ["bicycle-crunch", "bicycle_crunch"],
    ["swimming", "swim"],
    ["ski-machine", "ski_erg"],
    ["stair-climber", "stairs"],
    ["lunge-with-rotation", "lunge_rotation"],
    ["deep-squat-hold", "deep_squat_hold"],
    ["open-book-rotation", "open_book"],
  ];
  it.each(cases)("%s → %s", (slug, family) => {
    expect(demoForSlug(slug)?.family).toBe(family);
  });
});

describe("custom exercises", () => {
  it("resolve through the same rules from their name, pattern and equipment", () => {
    expect(demoForExercise({ name: "My Zercher Squat", pattern: "squat", equipment: "barbell", mechanic: "compound" }).family).toBe("squat_bar");
    expect(demoForExercise({ name: "Cable Lateral Raise (lean away)", pattern: "lateral_delt", equipment: "cable" }).family).toBe("lateral_raise");
    expect(demoForExercise({ name: "Sled Push", pattern: "carry", equipment: "machine" }).family).toBe("sled_push");
  });

  it("fall back to the pattern when the name says nothing useful", () => {
    const spec = demoForExercise({ name: "Thing 1", pattern: "vertical_pull", equipment: "bodyweight" });
    expect(spec).toMatchObject({ family: "pull_up", source: "pattern" });
    expect(demoForExercise({ name: "Thing 2", pattern: "horizontal_push", equipment: "machine" }).family).toBe("machine_press");
  });

  it("use the ready stance when nothing matches, and unknown equipment draws no gear", () => {
    expect(demoForExercise({ name: "Thing 3", pattern: null, equipment: "spaceship" })).toEqual({
      family: "stance",
      equipment: "bodyweight",
      source: "fallback",
    });
  });

  it("library slugs win over the name of a custom row with a different slug", () => {
    expect(demoForExercise({ slug: "plank", name: "Bench Press", equipment: "bodyweight" }).family).toBe("plank");
  });
});

describe("custom exercises with unusual names and no pattern (picker, logger)", () => {
  it("fall back to the main muscle and equipment instead of the ready stance", () => {
    const cases: [string, string, string][] = [
      ["chest", "machine", "machine_press"],
      ["chest", "bodyweight", "push_up"],
      ["chest", "cable", "fly"],
      ["chest", "dumbbell", "bench_press"],
      ["back", "cable", "seated_row"],
      ["back", "barbell", "row"],
      ["lats", "bodyweight", "pull_up"],
      ["lats", "cable", "pulldown"],
      ["shoulders", "machine", "seated_press"],
      ["shoulders", "dumbbell", "overhead_press"],
      ["rear_delts", "dumbbell", "rear_delt_fly"],
      ["traps", "barbell", "shrug"],
      ["quads", "barbell", "squat_bar"],
      ["quads", "machine", "leg_press"],
      ["quads", "bodyweight", "squat_bw"],
      ["hamstrings", "machine", "leg_curl_lying"],
      ["hamstrings", "barbell", "rdl"],
      ["glutes", "cable", "glute_kickback"],
      ["glutes", "barbell", "hip_thrust"],
      ["calves", "machine", "calf_raise"],
      ["biceps", "cable", "curl"],
      ["triceps", "cable", "pushdown"],
      ["triceps", "bodyweight", "dip"],
      ["triceps", "dumbbell", "overhead_extension"],
      ["forearms", "dumbbell", "wrist_curl"],
      ["abs", "cable", "cable_crunch"],
      ["abs", "bodyweight", "crunch"],
      ["lower_back", "bodyweight", "back_extension"],
      ["cardio", "machine", "bike"],
      ["cardio", "bodyweight", "run"],
    ];
    for (const [primaryMuscle, equipment, family] of cases) {
      expect(demoForExercise({ name: "Zorbik 3000", equipment, primaryMuscle }), `${primaryMuscle} + ${equipment}`).toMatchObject({ family, source: "muscle" });
    }
  });

  it("let the tracking type decide for timed and distance exercises", () => {
    expect(demoForExercise({ name: "Zorbik", equipment: "bodyweight", primaryMuscle: "abs", trackingType: "duration" }).family).toBe("plank");
    expect(demoForExercise({ name: "Zorbik", equipment: "bodyweight", primaryMuscle: "quads", trackingType: "duration" }).family).toBe("wall_sit");
    expect(demoForExercise({ name: "Zorbik", equipment: "bodyweight", primaryMuscle: "lats", trackingType: "duration" }).family).toBe("dead_hang");
    expect(demoForExercise({ name: "Zorbik", equipment: "bodyweight", primaryMuscle: "cardio", trackingType: "duration" }).family).toBe("jumping_jacks");
    expect(demoForExercise({ name: "Zorbik", equipment: "bodyweight", primaryMuscle: "cardio", trackingType: "distance_duration" }).family).toBe("run");
    expect(demoForExercise({ name: "Zorbik", equipment: "machine", primaryMuscle: "cardio", trackingType: "distance_duration" }).family).toBe("bike");
    expect(demoForExercise({ name: "Zorbik", equipment: "dumbbell", primaryMuscle: "forearms", trackingType: "weight_distance" }).family).toBe("carry");
    expect(demoForExercise({ name: "Zorbik", equipment: "machine", primaryMuscle: "quads", trackingType: "weight_distance" }).family).toBe("sled_push");
    // With no muscle at all, the tracking type alone still helps.
    expect(demoForExercise({ name: "Zorbik", equipment: "bodyweight", trackingType: "distance_duration" })).toMatchObject({ family: "run", source: "muscle" });
    expect(demoForExercise({ name: "Zorbik", equipment: "bodyweight", trackingType: "duration" })).toMatchObject({ family: "plank", source: "muscle" });
  });

  it("still prefer a name rule, then the pattern, over the muscle", () => {
    expect(demoForExercise({ name: "My Lunge", equipment: "dumbbell", primaryMuscle: "glutes" }).family).toBe("lunge");
    expect(demoForExercise({ name: "Zorbik", equipment: "bodyweight", pattern: "vertical_pull", primaryMuscle: "biceps" })).toMatchObject({
      family: "pull_up",
      source: "pattern",
    });
  });

  it("give every muscle, equipment and tracking type a real family (never the ready stance)", () => {
    for (const m of MUSCLES)
      for (const e of [...EQUIPMENT, "band", "spaceship"])
        for (const t of TRACKING_TYPES) {
          const family = muscleDefault(m, demoForExercise({ name: "x", equipment: e }).equipment, t);
          expect(family, `${m}/${e}/${t}`).not.toBeNull();
          expect(FAMILIES[family!], `${m}/${e}/${t} → ${family}`).toBeDefined();
        }
  });

  it("use the ready stance only when the muscle is unknown and the tracking type says nothing", () => {
    expect(demoForExercise({ name: "Zorbik", equipment: "dumbbell", primaryMuscle: "elbows" })).toMatchObject({ family: "stance", source: "fallback" });
    expect(demoForExercise({ name: "Zorbik", equipment: "dumbbell", trackingType: "weight_reps" })).toMatchObject({ family: "stance", source: "fallback" });
  });
});

describe("text", () => {
  it("describes the movement for screen readers and lists the family's cues", () => {
    const spec = demoForSlug("barbell-back-squat")!;
    expect(demoAriaLabel("Barbell Back Squat", spec)).toBe("Animated demo of Barbell Back Squat: a figure sits down into a squat and stands back up.");
    expect(demoCues(spec).length).toBeGreaterThanOrEqual(2);
  });
});

describe("worked muscles on the demo (Phase 18)", () => {
  it("carries every library exercise's main and other muscles", async () => {
    const raw = (await import("@/data/exercises.json")).default as { slug: string; primaryMuscle: string; secondaryMuscles?: string[] }[];
    for (const e of raw) {
      const s = demoForSlug(e.slug)!;
      expect(s.muscle, e.slug).toBe(e.primaryMuscle);
      expect([...(s.otherMuscles ?? [])], e.slug).toEqual(e.secondaryMuscles ?? []);
    }
  });
  it("carries a custom exercise's muscles, and none when it has none", () => {
    expect(demoForExercise({ name: "My lift", equipment: "dumbbell", primaryMuscle: "biceps", secondaryMuscles: ["forearms"] })).toMatchObject({
      muscle: "biceps",
      otherMuscles: ["forearms"],
    });
    const plain = demoForExercise({ name: "My lift", equipment: "dumbbell" });
    expect(plain.muscle).toBeUndefined();
    expect(plain.otherMuscles).toBeUndefined();
  });
});
