import { avoidedLast } from "./avoid";
import { canDo, hasEverything, type EquipmentItem } from "./equipment";
import type { TrainingFocus } from "./focus";
import { allowedForLevel, EXERCISES, PROGRAM_EXERCISES, type Exercise, type Level } from "./library";
import { SESSION_TEMPLATES, type SessionType } from "./templates";

const LEVEL_RANK: Record<Level, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/**
 * Candidates for a slot in preference order. Beginners get beginner exercises in library order.
 * For others, harder compound lifts come before easier compound options (library order between them);
 * isolation work always keeps library order, so niche advanced moves aren't the default.
 */
export function candidates(pattern: Exercise["pattern"], level: Level, library: readonly Exercise[]): Exercise[] {
  const allowed = library.filter((e) => e.pattern === pattern && allowedForLevel(e, level));
  if (level === "beginner") return allowed;
  const tier = (e: Exercise) => (e.mechanic === "compound" ? Math.min(LEVEL_RANK[e.level], 1) : 0);
  return allowed
    .map((e, i) => ({ e, i }))
    .sort((a, b) => tier(b.e) - tier(a.e) || a.i - b.i)
    .map((x) => x.e);
}

/**
 * Rotating pick (variant B starts one further down; quick workouts use any whole number) among non-avoided candidates,
 * skipping used ones.
 */
export function rotatingPick(list: readonly Exercise[], variant: number, used: ReadonlySet<string>, avoid: ReadonlySet<string>): Exercise | undefined {
  const preferred = list.filter((e) => !avoid.has(e.slug));
  for (let k = 0; k < preferred.length; k++) {
    const c = preferred[(variant + k) % preferred.length];
    if (!used.has(c.slug)) return c;
  }
  return undefined;
}

export interface SelectOptions {
  /** Your equipment (Phase 19). Undefined or everything ticked: no filtering at all (picks exactly as before). */
  equipment?: readonly EquipmentItem[];
  /** Where to look when nothing in `library` fits your equipment: the whole library by default. */
  fallbackLibrary?: readonly Exercise[];
}

/**
 * Fills the first `count` slots of a session template. Variant B starts one step further down each
 * candidate list, so A and B days differ. Exercises never repeat within a session.
 * Avoided exercises (Phase 16) are tried only after every other candidate for the slot, so they're left out
 * whenever there's another option; an empty avoid list gives exactly the same picks as before.
 *
 * Equipment (Phase 19), per slot: what you can do and don't avoid → the same from the whole library (so a home or
 * bodyweight plan gets e.g. bodyweight squats) → what you can do but avoid → the exercise you'd get without the
 * equipment filter. That last one is never dropped; screens mark it "needs equipment you don't have" via canDo.
 */
export function selectSessionExercises(
  type: SessionType,
  variant: 0 | 1,
  count: number,
  level: Level,
  library: readonly Exercise[] = PROGRAM_EXERCISES,
  avoid: ReadonlySet<string> = new Set(),
  options: SelectOptions = {},
): Exercise[] {
  const slots = SESSION_TEMPLATES[type].slice(0, count);
  const filter = options.equipment && !hasEverything(options.equipment) ? new Set(options.equipment) : null;
  const used = new Set<string>();
  const picked: Exercise[] = [];
  for (const pattern of slots) {
    const all = candidates(pattern, level, library);
    let choice: Exercise | undefined;
    if (filter) {
      const owned = all.filter((e) => canDo(e, filter));
      const wider = candidates(pattern, level, options.fallbackLibrary ?? EXERCISES).filter((e) => canDo(e, filter));
      choice =
        rotatingPick(owned, variant, used, avoid) ??
        rotatingPick(wider, variant, used, avoid) ??
        [...owned, ...wider].find((c) => avoid.has(c.slug) && !used.has(c.slug));
    }
    choice ??= rotatingPick(all, variant, used, avoid);
    // Only avoided ones left for this slot: take the first unused one rather than fail.
    choice ??= avoidedLast(all, avoid).find((c) => !used.has(c.slug));
    if (!choice) throw new Error(`No exercise available for ${pattern} at ${level}`);
    used.add(choice.slug);
    picked.push(choice);
  }
  return picked;
}

export interface Prescription {
  slug: string;
  sets: number;
  repMin: number;
  repMax: number;
  restSeconds: number;
}

/**
 * Sets × reps × rest for an exercise at a given position.
 * The first two compound lifts are the session's main lifts (heavier, fewer reps, longer rest).
 * Training focus (Phase 19) changes only these numbers: "muscle" is exactly the original behaviour. Beginners keep their
 * gentler ranges whatever the focus, except main lifts at 5–8 for Strength.
 */
export function prescribe(exercise: Exercise, index: number, level: Level, minutes: number, extraSets = 0, focus: TrainingFocus = "muscle"): Prescription {
  const main = index < 2 && exercise.mechanic === "compound";
  const compound = exercise.mechanic === "compound";
  const short = minutes <= 45;
  let p: Omit<Prescription, "slug">;

  if (level === "beginner") {
    if (main) p = focus === "strength" ? { sets: 3, repMin: 5, repMax: 8, restSeconds: 120 } : { sets: 3, repMin: 8, repMax: 10, restSeconds: 120 };
    else if (compound) p = { sets: 3, repMin: 8, repMax: 12, restSeconds: 90 };
    else p = { sets: 2, repMin: 12, repMax: 15, restSeconds: 60 };
  } else {
    const mainSets = short ? 3 : 4;
    switch (focus) {
      case "strength":
        if (main) p = { sets: mainSets + 1, repMin: 3, repMax: 5, restSeconds: 180 };
        else if (compound) p = { sets: 3, repMin: 6, repMax: 8, restSeconds: 120 };
        else p = { sets: 3, repMin: 8, repMax: 12, restSeconds: 75 };
        break;
      case "fat_loss":
        if (main) p = { sets: mainSets, repMin: 8, repMax: 10, restSeconds: 120 };
        else if (compound) p = { sets: 3, repMin: 10, repMax: 12, restSeconds: 90 };
        else p = { sets: 3, repMin: 12, repMax: 15, restSeconds: 45 };
        break;
      case "general":
        if (main) p = { sets: mainSets, repMin: 8, repMax: 12, restSeconds: 90 };
        else if (compound) p = { sets: 3, repMin: 10, repMax: 12, restSeconds: 90 };
        else p = { sets: 2, repMin: 12, repMax: 15, restSeconds: 60 };
        break;
      default:
        if (main) p = { sets: mainSets, repMin: 6, repMax: 8, restSeconds: 150 };
        else if (compound) p = { sets: 3, repMin: 8, repMax: 12, restSeconds: 120 };
        else p = { sets: 3, repMin: 10, repMax: 15, restSeconds: 75 };
    }
  }

  if (index < 4) p.sets += extraSets;
  return { slug: exercise.slug, ...p };
}
