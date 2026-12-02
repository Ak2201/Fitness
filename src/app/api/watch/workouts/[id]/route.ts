import { NextResponse } from "next/server";
import { handleWatch, watchError } from "@/lib/watch/route.server";
import { watchExercises } from "@/lib/watch/view";
import { uuidParam } from "@/lib/validation/watch";
import { discardWorkoutFor, loadWorkout } from "@/lib/workouts/service.server";

type Params = { params: Promise<{ id: string }> };
const GONE = "That workout isn't available any more.";

/** The workout with every set's target, last time's numbers and what's logged so far. */
export async function GET(request: Request, { params }: Params) {
  const id = uuidParam.safeParse((await params).id);
  if (!id.success) return watchError(404, GONE);
  return handleWatch(request, null, async (_input, ctx) => {
    const loaded = await loadWorkout(ctx, id.data);
    if (!loaded) return watchError(404, GONE);
    const w = loaded.workout;
    return NextResponse.json({
      id: w.id,
      name: w.name,
      startedAt: w.started_at,
      finished: w.finished_at !== null,
      isDeload: w.is_deload,
      units: loaded.units,
      exercises: watchExercises(loaded.exercises),
    });
  });
}

/** Discards a workout in progress (finished workouts are deleted from the web app only). */
export async function DELETE(request: Request, { params }: Params) {
  const id = uuidParam.safeParse((await params).id);
  if (!id.success) return watchError(404, GONE);
  return handleWatch(request, null, async (_input, ctx) => {
    const { data: w } = await ctx.supabase.from("workout_logs").select("finished_at").eq("id", id.data).maybeSingle();
    if (!w) return NextResponse.json({ ok: true });
    if (w.finished_at) return watchError(409, "That workout is already finished.");
    const done = await discardWorkoutFor(ctx.supabase, id.data);
    return done.ok ? NextResponse.json({ ok: true }) : watchError(500, done.error);
  });
}
