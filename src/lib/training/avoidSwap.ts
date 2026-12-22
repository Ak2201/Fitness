import { EXERCISES, EXERCISES_BY_SLUG, type Exercise } from "./library";
import { plateauAlternatives } from "./plateau";
import type { AvoidList } from "./avoid";

/**
 * Exercises to avoid, applied right away (Phase 17). When a workout starts from a plan session, each exercise on the
 * avoid list is swapped for the first alternative the plateau logic suggests (same main muscle and movement pattern,
 * not avoided, not already in the session), preferring one with the same tracking type so the sets keep their shape.
 * Sets, rep range, rest and position stay as planned; targets are then planned for the new exercise. With no
 * alternative the exercise stays (the avoid list is a preference, not a ban) and the logger notes it.
 * Routines are never changed: a routine is the user's own choice.
 */

export interface AvoidSwapResult<T> {
  planned: T[];
  swaps: { from: string; to: string }[];
  /** Avoided exercises that stayed because nothing similar was available. */
  kept: string[];
}

export function swapAvoidedPlanned<T extends { exercise_slug: string }>(
  planned: readonly T[],
  avoid: AvoidList,
  library: readonly Exercise[] = EXERCISES,
): AvoidSwapResult<T> {
  const avoidSet = new Set(avoid);
  if (avoidSet.size === 0 || !planned.some((p) => avoidSet.has(p.exercise_slug))) return { planned: [...planned], swaps: [], kept: [] };
  const inSession = new Set(planned.map((p) => p.exercise_slug));
  const swaps: { from: string; to: string }[] = [];
  const kept: string[] = [];
  const out = planned.map((p) => {
    const slug = p.exercise_slug;
    if (!avoidSet.has(slug)) return p;
    const source = EXERCISES_BY_SLUG.get(slug);
    const exclude = [...inSession];
    const sameType = source
      ? plateauAlternatives(
          slug,
          avoid,
          exclude,
          library.filter((e) => e.trackingType === source.trackingType),
        )
      : [];
    const pick = sameType[0] ?? plateauAlternatives(slug, avoid, exclude, library)[0];
    if (!pick) {
      kept.push(slug);
      return p;
    }
    inSession.add(pick.slug);
    swaps.push({ from: slug, to: pick.slug });
    return { ...p, exercise_slug: pick.slug };
  });
  return { planned: out, swaps, kept };
}

/**
 * Exercises in a plan-session workout that are still on the avoid list and came from the session itself: the ones
 * the swap had to keep. Worked out when the logger opens, so nothing extra is stored.
 */
export function keptAvoided(input: { workoutSlugs: readonly string[]; sessionSlugs: readonly string[]; avoid: AvoidList }): string[] {
  const avoid = new Set(input.avoid);
  const session = new Set(input.sessionSlugs);
  return [...new Set(input.workoutSlugs)].filter((s) => avoid.has(s) && session.has(s));
}
