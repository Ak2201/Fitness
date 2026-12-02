import { NextResponse } from "next/server";
import { getUnits } from "@/lib/units/queries";
import { handleWatch } from "@/lib/watch/route.server";
import { planUpNext } from "@/lib/watch/upNext.server";
import { getOpenWorkout } from "@/lib/workouts/queries";
import { getRoutineLibrary } from "@/lib/workouts/routineQueries";

/** The watch's start screen: units, a workout in progress, the plan's next session and your routines. */
export function GET(request: Request) {
  return handleWatch(request, null, async (_input, { supabase, userId, today }) => {
    const [units, open, upNext, library] = await Promise.all([getUnits(supabase, userId), getOpenWorkout(supabase), planUpNext(supabase, userId, today), getRoutineLibrary(supabase)]);
    const folders = new Map(library.folders.map((f) => [f.id, f.name]));
    return NextResponse.json({
      units,
      open: open ? { id: open.id, name: open.name, startedAt: open.started_at } : null,
      upNext,
      routines: library.routines
        .filter((r) => r.exercises.length > 0)
        .map((r) => ({ id: r.id, name: r.name, folder: r.folderId ? (folders.get(r.folderId) ?? null) : null, exercises: r.exercises.length })),
    });
  });
}
