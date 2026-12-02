import { NextResponse } from "next/server";
import { handleWatch, watchError } from "@/lib/watch/route.server";
import { watchStartSchema } from "@/lib/validation/watch";
import { startWorkoutFor } from "@/lib/workouts/service.server";

/** Starts a workout (plan session, routine or empty), or returns the one already in progress. */
export function POST(request: Request) {
  return handleWatch(request, watchStartSchema, async (req, ctx) => {
    const started = await startWorkoutFor(ctx, req);
    return started.ok ? NextResponse.json({ id: started.id, resumed: started.resumed }) : watchError(400, started.error);
  });
}
