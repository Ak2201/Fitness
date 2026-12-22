/**
 * Matching exercise names from another tracker's export to our exercise slugs, and guessing sensible
 * details for names the user chooses to create as custom exercises. Pure; the library list comes from the
 * database (built-in plus the user's own), so it keeps working as the library grows.
 */
import type { Equipment, Muscle } from "@/lib/training/library";
import type { ParsedSet } from "./csvImport";
import type { TrackingType } from "./tracking";

export interface LibraryExercise {
  slug: string;
  name: string;
  trackingType: TrackingType;
}

export type MatchKind = "exact" | "alias" | "fuzzy" | "none";

export interface ExerciseMatch {
  slug: string | null;
  kind: MatchKind;
  /** 1 for exact and alias matches; the similarity score for fuzzy ones; 0 when nothing is close. */
  confidence: number;
}

/** Fuzzy matches below this aren't suggested. */
export const FUZZY_MIN = 0.55;

const TOKEN_SYNONYMS: Record<string, string> = {
  db: "dumbbell",
  dbs: "dumbbell",
  dumbell: "dumbbell",
  bb: "barbell",
  kb: "kettlebell",
  bicep: "biceps",
  tricep: "triceps",
  pushup: "push up",
  pullup: "pull up",
  chinup: "chin up",
  situp: "sit up",
  pulldown: "pulldown",
  pushdown: "pushdown",
  flye: "fly",
  flyes: "fly",
  flies: "fly",
  ohp: "overhead press",
  rdl: "romanian deadlift",
  farmers: "farmer",
  "farmer's": "farmer",
  calves: "calf",
};

function singular(t: string): string {
  if (t.length <= 3 || t.endsWith("ss") || t.endsWith("us")) return t;
  if (/(ch|sh|x)es$/.test(t)) return t.slice(0, -2);
  if (t.endsWith("s")) return t.slice(0, -1);
  return t;
}

/**
 * Lowercase words with brackets moved to the front ("Bench Press (Barbell)" → "barbell bench press"),
 * punctuation removed, common abbreviations spelled out and plurals made singular.
 */
export function normaliseExerciseName(raw: string): string {
  let s = raw.toLowerCase().trim();
  const brackets: string[] = [];
  s = s.replace(/[([]([^)\]]*)[)\]]/g, (_, inner: string) => {
    brackets.push(inner);
    return " ";
  });
  s = `${brackets.join(" ")} ${s}`;
  s = s.replace(/[‘’']/g, "'").replace(/[^a-z0-9' ]+/g, " ");
  const words = s
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((w) => (TOKEN_SYNONYMS[w] ?? TOKEN_SYNONYMS[singular(w.replace(/'/g, ""))] ?? singular(w.replace(/'/g, ""))).split(" "));
  return words.join(" ");
}

/**
 * Common names other trackers use, written in normalised form (see `normaliseExerciseName`), → our slug.
 * Aliases whose slug isn't in the given library are ignored.
 */
export const EXERCISE_ALIASES: Record<string, string> = {
  "bench press": "barbell-bench-press",
  "flat bench press": "barbell-bench-press",
  "barbell flat bench press": "barbell-bench-press",
  "dumbbell flat bench press": "dumbbell-bench-press",
  "incline bench press": "incline-barbell-bench-press",
  "barbell incline bench press": "incline-barbell-bench-press",
  "dumbbell incline bench press": "incline-dumbbell-press",
  "dumbbell incline press": "incline-dumbbell-press",
  "machine chest press": "machine-chest-press",
  "chest press": "machine-chest-press",
  "chest press machine": "machine-chest-press",
  "barbell close grip bench press": "close-grip-bench-press",
  squat: "barbell-back-squat",
  "back squat": "barbell-back-squat",
  "barbell squat": "barbell-back-squat",
  "barbell front squat": "front-squat",
  "machine leg press": "leg-press",
  "machine hack squat": "hack-squat",
  "smith machine squat": "smith-machine-squat",
  "dumbbell goblet squat": "goblet-squat",
  "kettlebell goblet squat": "goblet-squat",
  deadlift: "conventional-deadlift",
  "barbell deadlift": "conventional-deadlift",
  "barbell romanian deadlift": "romanian-deadlift",
  "trap bar deadlift": "trap-bar-deadlift",
  "hex bar deadlift": "trap-bar-deadlift",
  "barbell hip thrust": "barbell-hip-thrust",
  "hip thrust": "barbell-hip-thrust",
  "dumbbell bulgarian split squat": "bulgarian-split-squat",
  "dumbbell lunge": "dumbbell-walking-lunge",
  "walking lunge": "dumbbell-walking-lunge",
  "dumbbell step up": "step-up",
  "step up": "step-up",
  "overhead press": "overhead-press",
  "barbell overhead press": "overhead-press",
  "military press": "overhead-press",
  "barbell shoulder press": "overhead-press",
  "standing overhead press": "overhead-press",
  "barbell strict press": "overhead-press",
  "dumbbell shoulder press": "seated-dumbbell-shoulder-press",
  "dumbbell seated shoulder press": "seated-dumbbell-shoulder-press",
  "dumbbell overhead press": "seated-dumbbell-shoulder-press",
  "machine shoulder press": "machine-shoulder-press",
  "dumbbell arnold press": "arnold-press",
  "dumbbell lateral raise": "dumbbell-lateral-raise",
  "lateral raise": "dumbbell-lateral-raise",
  "side lateral raise": "dumbbell-lateral-raise",
  "cable lateral raise": "cable-lateral-raise",
  "machine lateral raise": "machine-lateral-raise",
  "cable face pull": "face-pull",
  "machine reverse fly": "reverse-pec-deck",
  "rear delt fly": "bent-over-rear-delt-raise",
  "dumbbell rear delt fly": "bent-over-rear-delt-raise",
  "dumbbell rear delt raise": "bent-over-rear-delt-raise",
  "bent over row": "barbell-row",
  "barbell bent over row": "barbell-row",
  "dumbbell row": "one-arm-dumbbell-row",
  "dumbbell bent over row": "one-arm-dumbbell-row",
  "dumbbell single arm row": "one-arm-dumbbell-row",
  "single arm dumbbell row": "one-arm-dumbbell-row",
  "cable seated row": "seated-cable-row",
  "seated row": "seated-cable-row",
  "machine seated row": "seated-cable-row",
  "t bar row": "t-bar-row",
  "lat pulldown": "lat-pulldown",
  "cable lat pulldown": "lat-pulldown",
  "machine lat pulldown": "lat-pulldown",
  "close grip lat pulldown": "close-grip-lat-pulldown",
  "pull up": "pull-up",
  "chin up": "chin-up",
  "assisted pull up": "assisted-pull-up",
  "machine assisted pull up": "assisted-pull-up",
  "weighted pull up": "weighted-pull-up",
  "push up": "push-up",
  dip: "weighted-dip",
  "chest dip": "weighted-dip",
  "triceps dip": "weighted-dip",
  "weighted dip": "weighted-dip",
  "bench dip": "bench-dip",
  "machine leg extension": "leg-extension",
  "leg extension": "leg-extension",
  "machine lying leg curl": "lying-leg-curl",
  "lying leg curl": "lying-leg-curl",
  "leg curl": "lying-leg-curl",
  "machine seated leg curl": "seated-leg-curl",
  "standing calf raise": "standing-calf-raise",
  "machine standing calf raise": "standing-calf-raise",
  "calf raise": "standing-calf-raise",
  "machine seated calf raise": "seated-calf-raise",
  "machine hip abduction": "hip-abduction-machine",
  "hip abduction": "hip-abduction-machine",
  "cable fly": "cable-fly",
  "cable crossover": "cable-fly",
  "cable chest fly": "cable-fly",
  "machine fly": "pec-deck",
  "butterfly": "pec-deck",
  "machine pec deck": "pec-deck",
  "dumbbell chest fly": "dumbbell-fly",
  "dumbbell biceps curl": "dumbbell-curl",
  "biceps curl": "dumbbell-curl",
  "barbell biceps curl": "barbell-curl",
  "dumbbell hammer curl": "hammer-curl",
  "cable biceps curl": "cable-curl",
  "barbell preacher curl": "preacher-curl",
  "ez preacher curl": "preacher-curl",
  "dumbbell incline curl": "incline-dumbbell-curl",
  "triceps pushdown": "cable-triceps-pushdown",
  "cable triceps pushdown": "cable-triceps-pushdown",
  "triceps rope pushdown": "cable-triceps-pushdown",
  "cable triceps rope pushdown": "cable-triceps-pushdown",
  "cable overhead triceps extension": "overhead-cable-extension",
  "dumbbell overhead triceps extension": "dumbbell-overhead-extension",
  "dumbbell triceps extension": "dumbbell-overhead-extension",
  "barbell skullcrusher": "skull-crusher",
  "barbell skull crusher": "skull-crusher",
  "ez skull crusher": "skull-crusher",
  "lying triceps extension": "skull-crusher",
  "cable crunch": "cable-crunch",
  "hanging knee raise": "hanging-knee-raise",
  "ab wheel": "ab-wheel-rollout",
  "kettlebell swing": "kettlebell-swing",
  "farmer walk": "farmers-carry",
  "farmer carry": "farmers-carry",
  running: "outdoor-run",
  run: "outdoor-run",
  "treadmill running": "treadmill-run",
  treadmill: "treadmill-run",
  cycling: "stationary-bike",
  "stationary cycling": "stationary-bike",
  "machine cycling": "stationary-bike",
  bike: "stationary-bike",
  rowing: "rowing-machine",
  "machine rowing": "rowing-machine",
  rower: "rowing-machine",
  "jump rope": "jump-rope",
  skipping: "jump-rope",
};

function bigrams(s: string): string[] {
  const t = s.replace(/ /g, "");
  return Array.from({ length: Math.max(0, t.length - 1) }, (_, i) => t.slice(i, i + 2));
}

function dice<T>(a: T[], b: T[]): number {
  if (!a.length || !b.length) return 0;
  const counts = new Map<T, number>();
  for (const x of b) counts.set(x, (counts.get(x) ?? 0) + 1);
  let hits = 0;
  for (const x of a) {
    const n = counts.get(x) ?? 0;
    if (n > 0) {
      hits++;
      counts.set(x, n - 1);
    }
  }
  return (2 * hits) / (a.length + b.length);
}

/** Similarity of two normalised names, 0–1: word overlap (order-free) blended with letter pairs. */
export function nameSimilarity(a: string, b: string): number {
  const wordsA = [...new Set(a.split(" "))];
  const wordsB = [...new Set(b.split(" "))];
  return 0.6 * dice(wordsA, wordsB) + 0.4 * dice(bigrams(a), bigrams(b));
}

export interface Matcher {
  match(name: string): ExerciseMatch;
}

/** Builds a matcher over the library (built-in plus the user's own exercises). */
export function createMatcher(library: LibraryExercise[]): Matcher {
  const slugs = new Set(library.map((e) => e.slug));
  const byName = new Map<string, string>();
  for (const e of library) {
    const n = normaliseExerciseName(e.name);
    if (!byName.has(n)) byName.set(n, e.slug);
  }
  const aliases = new Map(Object.entries(EXERCISE_ALIASES).filter(([, slug]) => slugs.has(slug)));
  const candidates: [string, string][] = [...byName, ...aliases];
  return {
    match(name) {
      const n = normaliseExerciseName(name);
      if (!n) return { slug: null, kind: "none", confidence: 0 };
      const exact = byName.get(n);
      if (exact) return { slug: exact, kind: "exact", confidence: 1 };
      const alias = aliases.get(n);
      if (alias) return { slug: alias, kind: "alias", confidence: 1 };
      let best: { slug: string; score: number } | null = null;
      for (const [candidate, slug] of candidates) {
        const score = nameSimilarity(n, candidate);
        if (!best || score > best.score) best = { slug, score };
      }
      if (best && best.score >= FUZZY_MIN) return { slug: best.slug, kind: "fuzzy", confidence: Math.round(best.score * 100) / 100 };
      return { slug: null, kind: "none", confidence: best ? Math.round(best.score * 100) / 100 : 0 };
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Custom exercises for names with no match
// ---------------------------------------------------------------------------------------------

export interface CustomGuess {
  trackingType: TrackingType;
  primaryMuscle: Muscle;
  equipment: Equipment;
  mechanic: "compound" | "isolation";
}

/** How a new exercise is measured, from which values its sets carry. */
export function guessTrackingType(sets: ParsedSet[]): TrackingType {
  const any = (f: (s: ParsedSet) => boolean) => sets.some(f);
  const weighted = any((s) => (s.weightKg ?? 0) !== 0);
  const reps = any((s) => s.reps !== null && s.reps > 0);
  const distance = any((s) => (s.distanceM ?? 0) > 0);
  const time = any((s) => (s.durationSeconds ?? 0) > 0);
  if (reps) return weighted ? (any((s) => (s.weightKg ?? 0) < 0) ? "assisted_bodyweight" : "weight_reps") : "bodyweight_reps";
  if (distance) return weighted ? "weight_distance" : "distance_duration";
  if (time) return "duration";
  return "weight_reps";
}

const MUSCLE_WORDS: [RegExp, Muscle][] = [
  [/\b(run|running|jog|bike|cycl|row(ing|er)? machine|elliptical|stair|walk|swim|jump rope|skipping)/, "cardio"],
  [/\b(calf|calves)\b/, "calves"],
  [/\b(curl)\b.*\b(leg|hamstring)|\b(leg|hamstring)\b.*\bcurl|nordic|good morning/, "hamstrings"],
  [/\b(hip thrust|glute|bridge|kickback|abduct)/, "glutes"],
  [/\b(squat|leg press|lunge|leg extension|step up)/, "quads"],
  [/\b(deadlift|back extension|hyperextension)/, "lower_back"],
  [/\b(pulldown|pull up|chin up|pullover)/, "lats"],
  [/\b(row|shrug)/, "back"],
  [/\b(face pull|rear delt|reverse fly)/, "rear_delts"],
  [/\b(lateral raise|shoulder|overhead press|military|arnold|front raise|upright row)/, "shoulders"],
  [/\b(triceps|pushdown|skull|dip|extension)/, "triceps"],
  [/\b(curl|biceps)/, "biceps"],
  [/\b(bench|chest|fly|push up|pec)/, "chest"],
  [/\b(crunch|plank|sit up|ab|core|knee raise|leg raise|twist|hollow)/, "abs"],
  [/\b(wrist|grip|forearm|carry|farmer)/, "forearms"],
];

const EQUIPMENT_WORDS: [RegExp, Equipment][] = [
  [/\bsmith\b/, "smith_machine"],
  [/\b(trap|hex) bar\b/, "trap_bar"],
  [/\bbarbell|\bez\b/, "barbell"],
  [/\bdumbbell/, "dumbbell"],
  [/\bkettlebell/, "kettlebell"],
  [/\bcable|\brope\b/, "cable"],
  [/\bmachine|\bpress machine|\blever/, "machine"],
];

/** Starting details for a custom exercise created from an unmatched name (the user can change them). */
export function guessCustomExercise(name: string, sets: ParsedSet[]): CustomGuess {
  const n = normaliseExerciseName(name);
  const trackingType = guessTrackingType(sets);
  const primaryMuscle = MUSCLE_WORDS.find(([re]) => re.test(n))?.[1] ?? (trackingType === "distance_duration" ? "cardio" : "abs");
  const equipment = EQUIPMENT_WORDS.find(([re]) => re.test(n))?.[1] ?? (trackingType === "weight_reps" ? "machine" : "bodyweight");
  const compound = /\b(squat|deadlift|press|row|pull up|chin up|lunge|dip|thrust|clean|snatch|pulldown|push up)\b/.test(n);
  return { trackingType, primaryMuscle, equipment, mechanic: compound ? "compound" : "isolation" };
}
