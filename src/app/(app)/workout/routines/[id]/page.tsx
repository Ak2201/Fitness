import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Folder, Link2, Pencil, Play, Timer } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Button, buttonVariants } from "@/components/ui/button";
import { RoutineOptionsButton } from "@/components/workout/routines/RoutineOptionsButton";
import { requireUser } from "@/lib/auth/session";
import { DISCLAIMER } from "@/lib/config";
import { formatRest } from "@/lib/training/format";
import { getUnits } from "@/lib/units/queries";
import { getExerciseInfo, getOpenWorkout } from "@/lib/workouts/queries";
import { describeRoutineSet } from "@/lib/workouts/routineForm";
import { getRoutine, getRoutineLibrary } from "@/lib/workouts/routineQueries";
import { normalizeSupersets, routineCounts } from "@/lib/workouts/routines";
import { cn } from "@/lib/utils";
import { startRoutine } from "../actions";

export const metadata: Metadata = { title: "Routine" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPE_TAG = { warmup: "W", drop: "D", failure: "F" } as const;

export default function RoutinePage({ params }: PageProps<"/workout/routines/[id]">) {
  return (
    <div className="grid gap-5">
      <Link href="/workout" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Workout
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <RoutineContent params={params} />
      </Suspense>
    </div>
  );
}

async function RoutineContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase, userId } = await requireUser();
  const [routine, { folders }, open, units] = await Promise.all([getRoutine(supabase, id), getRoutineLibrary(supabase), getOpenWorkout(supabase), getUnits(supabase, userId)]);
  if (!routine) notFound();
  const info = await getExerciseInfo(supabase, routine.exercises.map((e) => e.exerciseSlug));
  const counts = routineCounts(routine.exercises);
  const groups = normalizeSupersets(routine.exercises.map((e) => e.supersetGroup));
  const folder = folders.find((f) => f.id === routine.folderId);

  return (
    <>
      <header className="grid gap-1">
        {folder && (
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <Folder className="size-4" aria-hidden /> {folder.name}
          </p>
        )}
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{routine.name}</h1>
          <div className="flex gap-1.5">
            <Link href={`/workout/routines/${id}/edit`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "h-9")}>
              <Pencil aria-hidden /> Edit
            </Link>
            <RoutineOptionsButton routine={routine} folders={folders} />
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {counts.exercises} {counts.exercises === 1 ? "exercise" : "exercises"} · {counts.sets} {counts.sets === 1 ? "set" : "sets"}
        </p>
        {routine.notes && <p className="mt-1 text-sm">{routine.notes}</p>}
      </header>

      {open ? (
        <Link href={`/workout/log/${open.id}`} className={cn(buttonVariants(), "h-12 w-full")}>
          <Play aria-hidden /> Continue {open.name}
        </Link>
      ) : (
        <form action={startRoutine}>
          <input type="hidden" name="routineId" value={routine.id} />
          <Button type="submit" className="h-12 w-full">
            <Play aria-hidden /> Start routine
          </Button>
        </form>
      )}

      <ol className="grid gap-3">
        {routine.exercises.map((e, i) => {
          const type = info(e.exerciseSlug)?.trackingType ?? "weight_reps";
          let n = 0;
          return (
            <li key={e.exerciseSlug} className={cn("rounded-xl border bg-card", groups[i] !== null && "border-l-4 border-l-violet-500")}>
              <div className="border-b px-4 py-2.5">
                {groups[i] !== null && (
                  <p className="flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-400">
                    <Link2 className="size-3.5" aria-hidden /> Superset {String.fromCharCode(64 + groups[i]!)}
                  </p>
                )}
                <h2 className="font-medium">
                  <Link href={`/workout/exercises/${e.exerciseSlug}`} className="hover:underline">
                    {info(e.exerciseSlug)?.name ?? e.exerciseSlug}
                  </Link>
                </h2>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Timer className="size-3.5" aria-hidden /> Rest {e.restSeconds === 0 ? "off" : formatRest(e.restSeconds)}
                </p>
                {e.notes && <p className="mt-1 text-sm">{e.notes}</p>}
              </div>
              <ol className="divide-y text-sm">
                {e.sets.map((s, j) => (
                  <li key={j} className="flex items-center justify-between gap-2 px-4 py-2 tabular-nums">
                    <span className="text-muted-foreground">Set {s.type === "warmup" ? "W" : (++n, s.type === "normal" ? n : TYPE_TAG[s.type])}</span>
                    <span>{describeRoutineSet(type, s, units)}</span>
                  </li>
                ))}
              </ol>
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-muted-foreground">
        &ldquo;Auto&rdquo; sets get their target when you start: last time&apos;s numbers plus a little more. {DISCLAIMER}
      </p>
    </>
  );
}
