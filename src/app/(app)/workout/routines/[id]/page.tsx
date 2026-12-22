import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Folder, Link2, Pencil, Play, Timer } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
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
import { RoutineShareSection } from "../_share/RoutineShareSection";

export const metadata: Metadata = { title: "Routine" };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TYPE_TAG = { warmup: "W", drop: "D", failure: "F" } as const;

export default function RoutinePage({ params }: PageProps<"/workout/routines/[id]">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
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
      <div className="grid gap-2">
        <PageHeader
          back={{ href: "/workout", label: "Workout" }}
          wrap
          title={routine.name}
          overline={
            folder ? (
              <span className="flex items-center gap-1">
                <Folder className="size-3.5" aria-hidden /> {folder.name}
              </span>
            ) : undefined
          }
          actions={
            <>
              <Link
                href={`/workout/routines/${id}/edit`}
                className={buttonVariants({ variant: "outline", size: "sm", className: "relative after:absolute after:inset-x-0 after:-inset-y-1" })}
              >
                <Pencil aria-hidden /> Edit
              </Link>
              <RoutineOptionsButton routine={routine} folders={folders} />
            </>
          }
          description={`${counts.exercises} ${counts.exercises === 1 ? "exercise" : "exercises"} · ${counts.sets} ${counts.sets === 1 ? "set" : "sets"}`}
        />
        {routine.notes && <p className="text-sm">{routine.notes}</p>}
      </div>

      {open ? (
        <Link href={`/workout/log/${open.id}`} className={buttonVariants({ size: "xl", className: "w-full min-w-0" })}>
          <Play aria-hidden /> <span className="truncate">Continue {open.name}</span>
        </Link>
      ) : (
        <form action={startRoutine}>
          <input type="hidden" name="routineId" value={routine.id} />
          <Button type="submit" size="xl" className="w-full">
            <Play aria-hidden /> Start routine
          </Button>
        </form>
      )}

      <ol className="grid gap-3">
        {routine.exercises.map((e, i) => {
          const type = info(e.exerciseSlug)?.trackingType ?? "weight_reps";
          let n = 0;
          return (
            <li key={e.exerciseSlug} className={cn("overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card", groups[i] !== null && "border-l-4 border-l-info-text")}>
              <div className="grid gap-0.5 border-b border-border/70 px-4 py-3">
                {groups[i] !== null && (
                  <p className="flex items-center gap-1 text-xs font-semibold text-info-text">
                    <Link2 className="size-3.5" aria-hidden /> Superset {String.fromCharCode(64 + groups[i]!)}
                  </p>
                )}
                <h2 className="text-[15px] leading-5 font-semibold">
                  <Link href={`/workout/exercises/${e.exerciseSlug}`} className="underline-offset-4 hover:underline">
                    {info(e.exerciseSlug)?.name ?? e.exerciseSlug}
                  </Link>
                </h2>
                <p className="flex items-center gap-1 text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                  <Timer className="size-3.5 text-brand-text" aria-hidden /> Rest {e.restSeconds === 0 ? "off" : formatRest(e.restSeconds)}
                </p>
                {e.notes && <p className="mt-1 text-sm">{e.notes}</p>}
              </div>
              <ol className="divide-y divide-border/70 text-sm">
                {e.sets.map((s, j) => (
                  <li key={j} className="flex min-h-11 items-center justify-between gap-3 px-4 py-2 tabular-nums">
                    <span className="shrink-0 text-muted-foreground">Set {s.type === "warmup" ? "W" : (++n, s.type === "normal" ? n : TYPE_TAG[s.type])}</span>
                    <span className="min-w-0 text-right font-medium">{describeRoutineSet(type, s, units)}</span>
                  </li>
                ))}
              </ol>
            </li>
          );
        })}
      </ol>
      <RoutineShareSection routineId={routine.id} />
      <p className="text-[13px] leading-[18px] text-muted-foreground">
        &ldquo;Auto&rdquo; sets get their target when you start: last time&apos;s numbers plus a little more. {DISCLAIMER}
      </p>
    </>
  );
}
