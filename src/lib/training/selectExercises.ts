import { avoidedLast } from "./avoid";
import { allowedForLevel, PROGRAM_EXERCISES, type Exercise, type Level } from "./library";
import { SESSION_TEMPLATES, type SessionType } from "./templates";

const LEVEL_RANK: Record<Level, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/**
 * Candidates for a slot in preference order. Beginners get beginner exercises in library order.
 * For others, harder compound lifts come before easier compound options (library order between them);
 * isolation work always keeps library order, so niche advanced moves aren't the default.
 */
function candidates(pattern: Exercise["pattern"], level: Level, library: readonly Exercise[]): Exercise[] {
  const allowed = library.filter((e) => e.pattern === pattern && allowedForLevel(e, level));
  if (level === "beginner") return allowed;
  const tier = (e: Exercise) => (e.mechanic === "compound" ? Math.min(LEVEL_RANK[e.level], 1) : 0);
  return allowed
    .map((e, i) => ({ e, i }))
    .sort((a, b) => tier(b.e) - tier(a.e) || a.i - b.i)
    .map((x) => x.e);
}

/**
 * Fills the first `count` slots of a session template. Variant B starts one step further down each
 * candidate list, so A and B days differ. Exercises never repeat within a session.
 * Avoided exercises (Phase 16) are tried only after every other candidate for the slot, so they're left out
 * whenever there's another option; an empty avoid list gives exactly the same picks as before.
 */
export function selectSessionExercises(
  type: SessionType,
  variant: 0 | 1,
  count: number,
  level: Level,
  library: readonly Exercise[] = PROGRAM_EXERCISES,
  avoid: ReadonlySet<string> = new Set(),
): Exercise[] {
  const slots = SESSION_TEMPLATES[type].slice(0, count);
  const used = new Set<string>();
  const picked: Exercise[] = [];
  for (const pattern of slots) {
    const all = candidates(pattern, level, library);
    const preferred = all.filter((e) => !avoid.has(e.slug));
    let choice: Exercise | undefined;
    for (let k = 0; k < preferred.length && !choice; k++) {
      const c = preferred[(variant + k) % preferred.length];
      if (!used.has(c.slug)) choice = c;
    }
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
 */
export function prescribe(exercise: Exercise, index: number, level: Level, minutes: number, extraSets = 0): Prescription {
  const main = index < 2 && exercise.mechanic === "compound";
  const short = minutes <= 45;
  let p: Omit<Prescription, "slug">;

  if (level === "beginner") {
    if (main) p = { sets: 3, repMin: 8, repMax: 10, restSeconds: 120 };
    else if (exercise.mechanic === "compound") p = { sets: 3, repMin: 8, repMax: 12, restSeconds: 90 };
    else p = { sets: 2, repMin: 12, repMax: 15, restSeconds: 60 };
  } else {
    if (main) p = { sets: short ? 3 : 4, repMin: 6, repMax: 8, restSeconds: 150 };
    else if (exercise.mechanic === "compound") p = { sets: 3, repMin: 8, repMax: 12, restSeconds: 120 };
    else p = { sets: 3, repMin: 10, repMax: 15, restSeconds: 75 };
  }

  if (index < 4) p.sets += extraSets;
  return { slug: exercise.slug, ...p };
}
