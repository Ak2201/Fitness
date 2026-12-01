import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { RoutineEditor } from "@/components/workout/routines/RoutineEditor";
import { requireUser } from "@/lib/auth/session";
import { getEditorData } from "@/lib/workouts/routineQueries";

export const metadata: Metadata = { title: "New routine" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function NewRoutinePage({ searchParams }: PageProps<"/workout/routines/new">) {
  return (
    <div className="grid gap-4">
      <Link href="/workout" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Workout
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">New routine</h1>
      <Suspense fallback={<PageSkeleton hero={false} cards={2} />}>
        <NewRoutine searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function NewRoutine({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { supabase, userId } = await requireUser();
  const data = await getEditorData(supabase, userId);
  const folder = typeof sp.folder === "string" && UUID.test(sp.folder) && data.folders.some((f) => f.id === sp.folder) ? sp.folder : null;
  return <RoutineEditor initial={null} defaultFolderId={folder} {...data} />;
}
