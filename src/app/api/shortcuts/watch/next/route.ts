import { nextSet } from "@/lib/watch/next";
import { handleWatchShortcut, say } from "@/lib/watch/shortcutAuth.server";
import { planUpNext } from "@/lib/watch/upNext.server";
import { watchExercises } from "@/lib/watch/view";
import { getOpenWorkout } from "@/lib/workouts/queries";
import { loadWorkout, startWorkoutFor } from "@/lib/workouts/service.server";

/**
 * "What's next" (and the first step of "Log next set", with ?start=1): the next set of the workout in progress.
 * With ?start=1 and no workout open, the plan's next session is started first (targets decided now, on the server).
 */
export function GET(request: Request) {
  const start = new URL(request.url).searchParams.get("start") === "1";
  return handleWatchShortcut(request, null, async (_input, ctx) => {
    let open = await getOpenWorkout(ctx.supabase);
    if (!open) {
      const upNext = await planUpNext(ctx.supabase, ctx.userId, ctx.today);
      if (!start) {
        return say(200, upNext ? `No workout in progress.\nNext in your plan: ${upNext.name}${upNext.isToday ? " (today)" : ""}.` : "No workout in progress.", { state: "idle" });
      }
      if (!upNext) return say(200, "No plan session to start. Start a workout on your phone first.", { state: "idle" });
      const started = await startWorkoutFor(ctx, { kind: "session", id: upNext.sessionId });
      if (!started.ok) return say(400, started.error, { state: "idle" });
      open = await getOpenWorkout(ctx.supabase);
      if (!open) return say(500, "Couldn't start the workout. Please try again.", { state: "idle" });
    }
    const loaded = await loadWorkout(ctx, open.id);
    if (!loaded) return say(404, "That workout isn't available any more.", { state: "idle" });
    const n = nextSet(watchExercises(loaded.exercises), loaded.units);
    if (!n) return say(200, `All sets done in ${open.name}.\nFinish it on your phone.`, { state: "done", workout: open.name });
    return say(200, n.message, {
      state: n.values ? "set" : "no_target",
      workout: open.name,
      exerciseSlug: n.exerciseSlug,
      setNumber: n.setNumber,
      reps: n.values?.reps ?? null,
      restSeconds: n.restSeconds,
    });
  });
}
