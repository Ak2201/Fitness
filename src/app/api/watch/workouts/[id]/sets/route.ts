import { NextResponse } from "next/server";
import { handleWatch, watchError } from "@/lib/watch/route.server";
import { uuidParam, watchDeleteSetSchema, watchSetSchema } from "@/lib/validation/watch";
import { deleteSetByNumber, saveSetFor } from "@/lib/workouts/service.server";

type Params = { params: Promise<{ id: string }> };

/** Saves one set (sending the same set again just updates it, so the watch can retry safely). */
export async function PUT(request: Request, { params }: Params) {
  const id = uuidParam.safeParse((await params).id);
  if (!id.success) return watchError(404, "That workout isn't available any more.");
  return handleWatch(request, watchSetSchema, async (set, ctx) => {
    const saved = await saveSetFor(ctx, { ...set, workoutId: id.data });
    return saved.ok ? NextResponse.json({ id: saved.id }) : watchError(400, saved.error, saved.fieldErrors ? { fieldErrors: saved.fieldErrors } : {});
  });
}

/** Removes a logged set by exercise and set number. */
export async function DELETE(request: Request, { params }: Params) {
  const id = uuidParam.safeParse((await params).id);
  if (!id.success) return watchError(404, "That workout isn't available any more.");
  return handleWatch(request, watchDeleteSetSchema, async (v, ctx) => {
    const done = await deleteSetByNumber(ctx.supabase, id.data, v.exerciseSlug, v.setNumber);
    return done.ok ? NextResponse.json({ ok: true }) : watchError(500, done.error);
  });
}
