import { revalidatePath } from "next/cache";
import { describeSet, nextSet } from "@/lib/watch/next";
import { handleWatchShortcut, say } from "@/lib/watch/shortcutAuth.server";
import { watchExercises } from "@/lib/watch/view";
import { watchLogNextSchema } from "@/lib/validation/watch";
import { getOpenWorkout } from "@/lib/workouts/queries";
import { loadWorkout, saveSetFor } from "@/lib/workouts/service.server";

/**
 * "Log next set": saves the next set of the workout in progress at its target (or with the reps you changed),
 * then says what's next and how long to rest. The set the Shortcut showed is sent back, so a set logged on the
 * phone in the meantime is never logged twice.
 */
export function POST(request: Request) {
  return handleWatchShortcut(request, watchLogNextSchema, async (v, ctx) => {
    const open = await getOpenWorkout(ctx.supabase);
    if (!open) return say(409, "No workout in progress. Run Log next set again to start one.", { restSeconds: 0 });
    const loaded = await loadWorkout(ctx, open.id);
    if (!loaded) return say(404, "That workout isn't available any more.", { restSeconds: 0 });
    const exercises = watchExercises(loaded.exercises);
    const n = nextSet(exercises, loaded.units);
    if (!n) return say(409, "All sets are already done. Finish the workout on your phone.", { restSeconds: 0 });
    if (v.exerciseSlug && (v.exerciseSlug !== n.exerciseSlug || v.setNumber !== n.setNumber)) {
      return say(409, "That set was already logged. Run Log next set again.", { restSeconds: 0 });
    }
    if (!n.values) return say(400, "This set has no target yet: log it on your phone.", { restSeconds: 0 });
    const values = { ...n.values, ...(v.reps !== undefined && n.values.reps !== null ? { reps: v.reps } : {}) };

    const saved = await saveSetFor(ctx, {
      workoutId: open.id,
      exerciseSlug: n.exerciseSlug,
      position: n.position,
      setNumber: n.setNumber,
      weightKg: values.weightKg,
      reps: values.reps,
      durationSeconds: values.durationSeconds,
      distanceM: values.distanceM,
      rpe: null,
      setType: n.setType,
    });
    if (!saved.ok) return say(400, saved.error, { restSeconds: 0 });
    revalidatePath("/workout");

    // What's next after this one.
    const after = exercises.map((e) => (e.slug !== n.exerciseSlug ? e : { ...e, sets: e.sets.map((s) => (s.setNumber === n.setNumber ? { ...s, saved: values } : s)) }));
    const following = nextSet(after, loaded.units);
    const logged = `Logged ${n.exerciseName}: ${describeSet(values, n.trackingType, loaded.units)}`;
    return say(200, following ? `${logged}\nNext: ${following.message.replace("\n", " · ")}` : `${logged}\nAll sets done. Finish on your phone.`, {
      restSeconds: following ? n.restSeconds : 0,
      done: !following,
    });
  });
}

