"use client";

import { addExercise, setSuperset } from "@/app/(app)/workout/actions";

/**
 * Adds exercises to a workout in the order they were picked; as a superset, each new one is linked
 * with the next. Resolves with the first error message, or null when everything was added.
 */
export async function addExercisesToWorkout(workoutId: string, slugs: readonly string[], asSuperset: boolean): Promise<string | null> {
  const added: string[] = [];
  for (const slug of slugs) {
    const r = await addExercise({ workoutId, exerciseSlug: slug });
    if (!r.ok) return r.error;
    if (r.id) added.push(r.id);
  }
  if (asSuperset && added.length > 1) {
    for (const id of added.slice(0, -1)) {
      const r = await setSuperset({ id, join: true });
      if (!r.ok) return r.error;
    }
  }
  return null;
}
