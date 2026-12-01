import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { RoutineEditor } from "@/components/workout/routines/RoutineEditor";
import { requireUser } from "@/lib/auth/session";
import { getEditorData, getRoutine } from "@/lib/workouts/routineQueries";

export const metadata: Metadata = { title: "Edit routine" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function EditRoutinePage({ params }: PageProps<"/workout/routines/[id]/edit">) {
  return (
    <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
      <EditRoutine params={params} />
    </Suspense>
  );
}

async function EditRoutine({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, userId } = await requireUser();
  const [routine, data] = await Promise.all([getRoutine(supabase, id), getEditorData(supabase, userId)]);
  if (!routine) notFound();
  return (
    <div className="grid gap-4">
      <Link href={`/workout/routines/${id}`} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> {routine.name}
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Edit routine</h1>
      <RoutineEditor initial={routine} {...data} />
    </div>
  );
}
