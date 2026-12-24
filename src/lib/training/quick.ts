import type { SetTarget } from "./overload";
import { canDo, type EquipmentItem } from "./equipment";
import { EXERCISES, EXERCISES_BY_SLUG, PROGRAM_EXERCISES, type Exercise, type Level, type Muscle, type Pattern } from "./library";
import { QUICK_FOCUS_LABELS, QUICK_MUSCLE_LABELS, MAX_SLOTS, type FinisherType, type QuickChoices, type QuickMuscle } from "./quickChoices";
import { candidates, prescribe, rotatingPick } from "./selectExercises";
import { estimateSessionMinutes, exerciseCountForMinutes, extraSetsForMinutes } from "./sessionSize";
import { SESSION_TEMPLATES } from "./templates";
import { MUSCLE_LABELS, type MapMuscle } from "@/lib/workouts/recovery";
import type { PlannedExercise } from "@/lib/workouts/start";
import type { TrackingType } from "@/lib/workouts/tracking";

/**
 * Quick workout (Phase 19): a one-off session built from a focus (or chosen muscles), the minutes you have and your
 * equipment. Same pattern templates, level rules and candidate order as the plan builder (`candidates`,
 * `rotatingPick`, `prescribe`), so variant 0 starts with the lifts your plan would pick. Pure: the server calls it for
 * the preview and again at start with the same validated choices; targets come later from overload history.
 *
 * - Only exercises you can do with the items (none for "Bodyweight only") and that aren't on your avoid list. A slot
 *   with nothing that fits is skipped; if that leaves fewer exercises than the time asks for, `short` says so (we never
 *   add a move you can't do).
 * - Muscles not ready on the recovery map are skipped while another slot can fill the session; they're used only when
 *   nothing else is left (`recoveringIncluded`), and the ones left out are listed (`skippedRecovering`).
 * - Size: `exerciseCountForMinutes` + `prescribe`; then sets (never below 2) and, if needed, the last exercises are
 *   trimmed until the estimate is within 3 minutes of the time chosen (20 minutes would otherwise come out at ~35).
 * - Variant (Shuffle) rotates every slot's pick; a swap rotates one slot. Same input → same workout.
 */

export interface QuickContext {
  level: Level;
  /** Your saved equipment (ignored when the choice is "bodyweight"). */
  items: readonly EquipmentItem[];
  avoid: readonly string[];
  /** Muscles the recovery map shows as not ready yet. */
  notReady: readonly Muscle[];
}

export interface QuickExercise {
  /** Index into the slot list: what a swap refers to. */
  slot: number;
  slug: string;
  name: string;
  pattern: Pattern;
  primaryMuscle: Muscle;
  trackingType: TrackingType;
  sets: number;
  repMin: number;
  repMax: number;
  restSeconds: number;
  /** Its main muscle is still recovering (only when nothing else fitted). */
  recovering: boolean;
  /** An exercise that isn't in the workout yet could take this slot. */
  canSwap: boolean;
}

export interface QuickWorkout {
  title: string;
  exercises: QuickExercise[];
  finisher: { slug: string; name: string; minutes: number } | null;
  /** A finisher was asked for but none of that type fits your equipment. */
  finisherUnavailable: boolean;
  /** Exercises then finisher, positions from 1: what the start path plans targets for. */
  planned: PlannedExercise[];
  /** Estimated minutes of the lifting part (warm-up included). */
  minutes: number;
  /** Including the finisher. */
  totalMinutes: number;
  /** Exercises the time asks for. */
  wanted: number;
  /** Fewer exercises fitted than the time asks for (equipment or avoid list). */
  short: boolean;
  skippedRecovering: Muscle[];
  recoveringIncluded: Muscle[];
}

/** Patterns per muscle chip, most important first. */
export const QUICK_MUSCLE_PATTERNS: Record<QuickMuscle, readonly Pattern[]> = {
  chest: ["horizontal_push", "chest_iso", "horizontal_push"],
  back: ["vertical_pull", "horizontal_pull", "vertical_pull", "horizontal_pull"],
  shoulders: ["vertical_push", "lateral_delt", "rear_delt"],
  arms: ["biceps", "triceps"],
  legs: ["squat", "hinge", "lunge", "quad_iso", "hamstring_iso", "calf"],
  glutes: ["glute", "hinge", "lunge", "glute"],
  abs: ["core"],
};

/** Library cardio exercises per finisher type, machine first (bodyweight-only users get the outdoor or rope option). */
export const FINISHER_SLUGS: Record<FinisherType, readonly string[]> = {
  walking: ["treadmill-walk", "outdoor-walk"],
  running: ["treadmill-run", "outdoor-run"],
  cycling: ["stationary-bike", "outdoor-cycling"],
  rowing: ["rowing-machine"],
  elliptical: ["elliptical-trainer"],
  hiit: ["air-bike", "jump-rope", "high-knees"],
};

/** The chosen muscles' patterns taking turns (first of each, then second of each…), repeated up to MAX_SLOTS. */
export function muscleSlots(muscles: readonly QuickMuscle[]): Pattern[] {
  const lists = muscles.map((m) => QUICK_MUSCLE_PATTERNS[m]);
  const round: Pattern[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) for (const l of lists) if (i < l.length) round.push(l[i]);
  if (round.length === 0) return [];
  return Array.from({ length: Math.max(round.length, MAX_SLOTS) }, (_, i) => round[i % round.length]).slice(0, MAX_SLOTS);
}

function slotsFor(choices: QuickChoices): Pattern[] {
  if (choices.focus === "muscles") return muscleSlots(choices.muscles);
  return [...SESSION_TEMPLATES[choices.focus]].slice(0, MAX_SLOTS);
}

const TITLE_MAX = 40;

/** "Quick · Upper · 45 min"; muscle names while they fit workout_logs.name (40), else "N muscle groups". */
export function quickTitle(choices: Pick<QuickChoices, "focus" | "muscles" | "minutes">): string {
  const end = ` · ${choices.minutes} min`;
  if (choices.focus !== "muscles") return `Quick · ${QUICK_FOCUS_LABELS[choices.focus]}${end}`;
  const named = `Quick · ${choices.muscles.map((m) => QUICK_MUSCLE_LABELS[m]).join(", ")}${end}`;
  if (named.length <= TITLE_MAX) return named;
  return `Quick · ${choices.muscles.length} muscle groups${end}`;
}

/** Fewest sets per exercise and exercises per session when trimming for time. */
const MIN_SETS = 2;
const MIN_EXERCISES = 2;
const OVER_MINUTES = 3;

export function buildQuickWorkout(
  choices: QuickChoices,
  context: QuickContext,
  library: readonly Exercise[] = EXERCISES,
  programLibrary: readonly Exercise[] = PROGRAM_EXERCISES,
): QuickWorkout {
  const items = new Set<EquipmentItem>(choices.place === "bodyweight" ? [] : context.items);
  const avoid = new Set(context.avoid);
  const notReady = new Set<Muscle>(context.notReady);
  const none = new Set<string>();
  const slots = slotsFor(choices);
  const wanted = exerciseCountForMinutes(choices.minutes);

  // What can fill each slot: the plan's own list first, then the rest of the library (as the plan builder falls back).
  const options = slots.map((pattern) => {
    const seen = new Set<string>();
    return [...candidates(pattern, context.level, programLibrary), ...candidates(pattern, context.level, library)].filter((e) => {
      if (seen.has(e.slug)) return false;
      seen.add(e.slug);
      return !avoid.has(e.slug) && canDo(e, items);
    });
  });
  const offset = () => choices.variant;

  const used = new Set<string>();
  const picks = new Map<number, { exercise: Exercise; recovering: boolean }>();
  const deferred: number[] = [];
  // Pass 1: slots in order, only exercises whose main muscle is ready; slots with only tired muscles wait.
  for (let s = 0; s < slots.length && picks.size < wanted; s++) {
    if (options[s].length === 0) continue;
    const ready = options[s].filter((e) => !notReady.has(e.primaryMuscle));
    const pick = rotatingPick(ready, offset(), used, none);
    if (pick) {
      used.add(pick.slug);
      picks.set(s, { exercise: pick, recovering: false });
    } else if (options[s].some((e) => !used.has(e.slug))) deferred.push(s);
  }
  // Pass 2: still short, so use the waiting slots (recovering muscles) in order.
  const skipped: Muscle[] = [];
  for (const s of deferred) {
    if (picks.size < wanted) {
      const pick = rotatingPick(options[s], offset(), used, none);
      if (pick) {
        used.add(pick.slug);
        picks.set(s, { exercise: pick, recovering: true });
        continue;
      }
    }
    const muscle = rotatingPick(options[s], offset(), used, none)?.primaryMuscle;
    if (muscle && !skipped.includes(muscle)) skipped.push(muscle);
  }

  // Swaps: after every slot has its pick, a swapped slot takes the n-th option not already in the workout, counting
  // on from its own pick (so slots sharing a pattern don't just trade places). Other slots stay as they are.
  const inWorkout = () => new Set([...picks.values()].map((p) => p.exercise.slug));
  for (const [s, pick] of [...picks.entries()].sort((a, b) => a[0] - b[0])) {
    const n = choices.swaps[s] ?? 0;
    if (n <= 0) continue;
    const taken = inWorkout();
    taken.delete(pick.exercise.slug);
    const list = options[s];
    const from = list.findIndex((e) => e.slug === pick.exercise.slug);
    // Options after its own pick, wrapping round to it last, so tapping on cycles back.
    const cycle = Array.from({ length: list.length }, (_, k) => list[(from + 1 + k) % list.length]).filter((e) => !taken.has(e.slug));
    const next = cycle[(n - 1) % cycle.length];
    if (!next || next.slug === pick.exercise.slug) continue;
    picks.set(s, { exercise: next, recovering: notReady.has(next.primaryMuscle) });
  }
  const finalSlugs = inWorkout();

  const ordered = [...picks.entries()].sort((a, b) => a[0] - b[0]);
  const extra = extraSetsForMinutes(choices.minutes);
  const exercises: QuickExercise[] = ordered.map(([slot, { exercise, recovering }], i) => {
    const p = prescribe(exercise, i, context.level, choices.minutes, extra);
    return {
      slot,
      slug: exercise.slug,
      name: exercise.name,
      pattern: exercise.pattern,
      primaryMuscle: exercise.primaryMuscle,
      trackingType: exercise.trackingType,
      sets: p.sets,
      repMin: p.repMin,
      repMax: p.repMax,
      restSeconds: p.restSeconds,
      recovering,
      canSwap: options[slot].some((e) => !finalSlugs.has(e.slug)),
    };
  });
  const short = exercises.length < wanted;

  // Fit the time: take a set off the exercise with the most (latest first), then drop the last exercise.
  const estimate = () => estimateSessionMinutes(exercises);
  while (exercises.length > 0 && estimate() > choices.minutes + OVER_MINUTES) {
    let at = -1;
    for (let i = exercises.length - 1; i >= 0; i--) if (exercises[i].sets > MIN_SETS && (at === -1 || exercises[i].sets > exercises[at].sets)) at = i;
    if (at !== -1) exercises[at].sets--;
    else if (exercises.length > MIN_EXERCISES) exercises.pop();
    else break;
  }

  let finisher: QuickWorkout["finisher"] = null;
  if (choices.finisher) {
    const ex = FINISHER_SLUGS[choices.finisher.type].map((s) => EXERCISES_BY_SLUG.get(s)).find((e): e is Exercise => !!e && canDo(e, items));
    if (ex) finisher = { slug: ex.slug, name: ex.name, minutes: choices.finisher.minutes };
  }

  const planned: PlannedExercise[] = exercises.map((e, i) => ({
    exercise_slug: e.slug,
    position: i + 1,
    sets: e.sets,
    rep_min: e.repMin,
    rep_max: e.repMax,
    rest_seconds: e.restSeconds,
  }));
  if (finisher) planned.push({ exercise_slug: finisher.slug, position: planned.length + 1, sets: 1, rep_min: 8, rep_max: 12, rest_seconds: 0 });

  const minutes = exercises.length ? estimate() : 0;
  const recoveringIncluded: Muscle[] = [];
  for (const e of exercises) if (e.recovering && !recoveringIncluded.includes(e.primaryMuscle)) recoveringIncluded.push(e.primaryMuscle);

  return {
    title: quickTitle(choices),
    exercises,
    finisher,
    finisherUnavailable: !!choices.finisher && !finisher,
    planned,
    minutes,
    totalMinutes: minutes + (finisher?.minutes ?? 0),
    wanted,
    short,
    skippedRecovering: skipped,
    recoveringIncluded,
  };
}

/** The finisher's target is the time you chose (one effort, no distance asked): set after targets are planned. */
export function withFinisherTarget<T extends { exercise_slug: string; targets: SetTarget[]; target_reason?: string; target_note?: string }>(
  rows: readonly T[],
  finisher: { slug: string; minutes: number } | null,
): T[] {
  if (!finisher) return [...rows];
  return rows.map((r) =>
    r.exercise_slug === finisher.slug
      ? {
          ...r,
          targets: [{ setNumber: 1, weightKg: null, reps: null, distanceM: null, durationSeconds: finisher.minutes * 60 }],
          // The planner's note would describe last time's distance; this target is only the time you chose.
          target_reason: "finisher",
          target_note: `Cardio finisher: about ${finisher.minutes} minutes at a pace you can keep.`,
        }
      : r,
  );
}

/** What the sheet shows: names and words only (decided here on the server; the client sends back choices, not this). */
export interface QuickPreview {
  title: string;
  minutes: number;
  totalMinutes: number;
  short: boolean;
  exercises: { slot: number; name: string; detail: string; recovering: boolean; canSwap: boolean }[];
  finisher: { name: string; minutes: number } | null;
  finisherUnavailable: boolean;
  skippedRecovering: string[];
  recoveringIncluded: string[];
}

const TIMED: ReadonlySet<TrackingType> = new Set(["duration", "distance_duration"]);
const muscleLabel = (m: Muscle) => (m === "cardio" ? "Cardio" : MUSCLE_LABELS[m as MapMuscle]);

/** "3 × 8–12" for reps; "3 sets" for timed work (the hold time comes from your history). */
export function quickPreview(w: QuickWorkout): QuickPreview {
  return {
    title: w.title,
    minutes: w.minutes,
    totalMinutes: w.totalMinutes,
    short: w.short,
    exercises: w.exercises.map((e) => ({
      slot: e.slot,
      name: e.name,
      detail: TIMED.has(e.trackingType) ? `${e.sets} ${e.sets === 1 ? "set" : "sets"}` : `${e.sets} × ${e.repMin}–${e.repMax}`,
      recovering: e.recovering,
      canSwap: e.canSwap,
    })),
    finisher: w.finisher ? { name: w.finisher.name, minutes: w.finisher.minutes } : null,
    finisherUnavailable: w.finisherUnavailable,
    skippedRecovering: w.skippedRecovering.map(muscleLabel),
    recoveringIncluded: w.recoveringIncluded.map(muscleLabel),
  };
}
