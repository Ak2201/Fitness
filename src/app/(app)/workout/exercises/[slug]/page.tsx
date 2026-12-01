import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { ExerciseTabs } from "@/components/workout/ExerciseTabs";
import { requireUser } from "@/lib/auth/session";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { getUnits } from "@/lib/units/queries";
import { exerciseSlugSchema } from "@/lib/validation/workout";
import { EXERCISE_TABS, exerciseRecords, toPastSessions, type ExerciseTab } from "@/lib/workouts/exerciseDetail";
import { exercisePoints } from "@/lib/workouts/exerciseStats";
import { getExerciseSessions } from "@/lib/workouts/statsQueries";
import { asTrackingType, TRACKING_LABELS } from "@/lib/workouts/tracking";

export const metadata: Metadata = { title: "Exercise" };
const label = (s: string) => s.replace(/_/g, " ");

export default function ExercisePage({ params, searchParams }: PageProps<"/workout/exercises/[slug]">) {
  return (
    <div className="grid gap-5">
      <Link href="/workout/exercises" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Exercises
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <ExerciseContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function ExerciseContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  if (!exerciseSlugSchema.safeParse(slug).success) notFound();
  const tab = (EXERCISE_TABS as readonly string[]).includes(String(sp.tab)) ? (sp.tab as ExerciseTab) : "summary";
  const { supabase, userId } = await requireUser();

  const lib = EXERCISES_BY_SLUG.get(slug);
  const custom = lib
    ? null
    : (await supabase.from("exercises").select("name, primary_muscle, secondary_muscles, equipment, instructions, tracking_type").eq("slug", slug).maybeSingle()).data;
  if (!lib && !custom) notFound();
  const ex = lib
    ? { name: lib.name, muscle: lib.primaryMuscle, secondary: lib.secondaryMuscles, equipment: lib.equipment, instructions: lib.instructions, type: lib.trackingType }
    : {
        name: custom!.name,
        muscle: custom!.primary_muscle,
        secondary: custom!.secondary_muscles ?? [],
        equipment: custom!.equipment,
        instructions: custom!.instructions,
        type: asTrackingType(custom!.tracking_type),
      };

  const [sessions, units] = await Promise.all([getExerciseSessions(supabase, slug), getUnits(supabase, userId)]);
  const points = exercisePoints(toPastSessions(sessions, ex.type), ex.type);
  const records = exerciseRecords(sessions, ex.type);

  return (
    <div className="grid gap-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{ex.name}</h1>
        <p className="text-sm text-muted-foreground capitalize">
          {label(ex.muscle)} · {label(ex.equipment)}
          {!lib && " · your exercise"}
        </p>
        {ex.secondary.length > 0 && <p className="text-xs text-muted-foreground">
            Also works: <span className="capitalize">{ex.secondary.map(label).join(", ")}</span>
          </p>}
        <p className="text-xs text-muted-foreground">Logged as: {TRACKING_LABELS[ex.type].name.toLowerCase()}</p>
      </header>
      <ExerciseTabs
        initialTab={tab}
        name={ex.name}
        type={ex.type}
        units={units}
        points={points}
        sessions={sessions.slice(0, 100)}
        records={records}
        instructions={ex.instructions ?? []}
      />
    </div>
  );
}
