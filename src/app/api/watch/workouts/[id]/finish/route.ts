import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { handleWatch, watchError } from "@/lib/watch/route.server";
import { uuidParam, watchFinishSchema } from "@/lib/validation/watch";
import { finishWorkoutFor, summaryFor } from "@/lib/workouts/service.server";

type Params = { params: Promise<{ id: string }> };

/** Finishes the workout and returns its summary (records judged against all earlier workouts). */
export async function POST(request: Request, { params }: Params) {
  const id = uuidParam.safeParse((await params).id);
  if (!id.success) return watchError(404, "That workout isn't available any more.");
  return handleWatch(request, watchFinishSchema, async (v, ctx) => {
    const done = await finishWorkoutFor(ctx.supabase, { workoutId: id.data, notes: v.notes });
    if (!done.ok) return watchError(400, done.error);
    for (const path of ["/workout", "/dashboard", "/progress", "/activity"]) revalidatePath(path);
    return NextResponse.json({ summary: await summaryFor(ctx, id.data) });
  });
}
