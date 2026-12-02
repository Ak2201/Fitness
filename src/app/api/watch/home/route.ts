import { NextResponse } from "next/server";
import { getLatestPlan } from "@/lib/plans/queries";
import { getProgramForPlan } from "@/lib/training/queries";
import { getUnits } from "@/lib/units/queries";
import { handleWatch } from "@/lib/watch/route.server";
import { getOpenWorkout } from "@/lib/workouts/queries";
import { getRoutineLibrary } from "@/lib/workouts/routineQueries";
import { getUpcoming } from "@/lib/workouts/upcoming";

/** The watch's start screen: units, a workout in progress, the plan's next session and your routines. */
export function GET(request: Request) {
  return handleWatch(request, null, async (_input, { supabase, userId, today }) => {
    const [units, open, plan, library] = await Promise.all([getUnits(supabase, userId), getOpenWorkout(supabase), getLatestPlan(supabase, userId), getRoutineLibrary(supabase)]);
    let upNext: { sessionId: string; name: string; exercises: number; isToday: boolean; date: string } | null = null;
    if (plan) {
      const loaded = await getProgramForPlan(supabase, plan.id);
      if (loaded) {
        const next = (await getUpcoming(supabase, loaded, today, 7)).days.find((d) => d.session);
        if (next?.session) {
          const exercises = loaded.sessions.find((s) => s.id === next.session!.id)?.exercises.length ?? 0;
          upNext = { sessionId: next.session.id, name: next.session.name, exercises, isToday: next.isToday, date: next.date };
        }
      }
    }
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
