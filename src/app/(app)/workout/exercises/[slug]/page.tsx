import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { Badge } from "@/components/ui/badge";
import { CustomExerciseActions } from "@/components/workout/CustomExerciseActions";
import { ExerciseTabs } from "@/components/workout/ExerciseTabs";
import { ExerciseDemo } from "@/components/exercise-demo/ExerciseDemo";
import { ExercisePictureEditor } from "@/components/exercise-demo/ExercisePictureEditor";
import { requireUser } from "@/lib/auth/session";
import { demoForExercise } from "@/lib/exercises/demo/mapping";
import { EXERCISE_IMAGE_BUCKET, EXERCISE_IMAGE_URL_SECONDS } from "@/lib/exercises/images";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { getUserToday } from "@/lib/time/server";
import { getUnits } from "@/lib/units/queries";
import { exerciseSlugSchema } from "@/lib/validation/workout";
import { customFromRow } from "@/lib/workouts/custom";
import { EXERCISE_TABS, exerciseRecords, toPastSessions, type ExerciseTab } from "@/lib/workouts/exerciseDetail";
import { exercisePoints } from "@/lib/workouts/exerciseStats";
import { getExerciseSessions } from "@/lib/workouts/statsQueries";
import { asTrackingType, TRACKING_LABELS } from "@/lib/workouts/tracking";

export const metadata: Metadata = { title: "Exercise" };
const label = (s: string) => s.replace(/_/g, " ");

export default function ExercisePage({ params, searchParams }: PageProps<"/workout/exercises/[slug]">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Suspense fallback={<PageSkeleton variant="stats" />}>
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
    : (
        await supabase
          .from("exercises")
          .select("slug, name, primary_muscle, secondary_muscles, equipment, mechanic, instructions, tracking_type, archived_at, pattern, image_path, user_id")
          .eq("slug", slug)
          .maybeSingle()
      ).data;
  if (!lib && !custom) notFound();
  const ex = lib
    ? {
        name: lib.name,
        muscle: lib.primaryMuscle,
        secondary: lib.secondaryMuscles,
        equipment: lib.equipment,
        instructions: lib.instructions,
        type: lib.trackingType,
      }
    : {
        name: custom!.name,
        muscle: custom!.primary_muscle,
        secondary: custom!.secondary_muscles ?? [],
        equipment: custom!.equipment,
        instructions: custom!.instructions,
        type: asTrackingType(custom!.tracking_type),
      };

  const [sessions, units, today] = await Promise.all([getExerciseSessions(supabase, slug), getUnits(supabase, userId), getUserToday()]);
  const points = exercisePoints(toPastSessions(sessions, ex.type), ex.type);
  // Phase 16: animated demo, or the custom exercise's own picture (10-minute link).
  const demo = demoForExercise({
    slug,
    name: ex.name,
    equipment: ex.equipment,
    mechanic: custom?.mechanic,
    pattern: custom?.pattern,
    primaryMuscle: ex.muscle,
    secondaryMuscles: ex.secondary,
  });
  const imageUrl = custom?.image_path
    ? ((await supabase.storage.from(EXERCISE_IMAGE_BUCKET).createSignedUrl(custom.image_path, EXERCISE_IMAGE_URL_SECONDS)).data?.signedUrl ?? null)
    : null;
  const ownsCustom = custom?.user_id === userId;
  const records = exerciseRecords(sessions, ex.type);

  return (
    <>
      <div className="grid gap-2">
        <PageHeader title={ex.name} wrap back={{ href: "/workout/exercises", label: "Exercises" }} />
        <p className="flex flex-wrap gap-1.5">
          <Badge variant="brand" className="capitalize">
            {label(ex.muscle)}
          </Badge>
          <Badge variant="secondary" className="capitalize">
            {label(ex.equipment)}
          </Badge>
          {!lib && <Badge variant="outline">your exercise</Badge>}
          {custom?.archived_at && <Badge variant="outline">archived</Badge>}
        </p>
        {ex.secondary.length > 0 && (
          <p className="text-[13px] leading-[18px] text-muted-foreground">
            Also works: <span className="capitalize">{ex.secondary.map(label).join(", ")}</span>
          </p>
        )}
        <p className="text-[13px] leading-[18px] text-muted-foreground">Logged as: {TRACKING_LABELS[ex.type].name.toLowerCase()}</p>
        {custom && <CustomExerciseActions exercise={customFromRow(custom)} archived={Boolean(custom.archived_at)} compact />}
      </div>
      <section aria-label="How to do it" className="grid gap-3">
        <ExerciseDemo spec={demo} name={ex.name} imageUrl={imageUrl} className="mx-auto w-full max-w-md" />
        {custom && ownsCustom && <ExercisePictureEditor slug={custom.slug} userId={userId} hasImage={Boolean(custom.image_path)} />}
      </section>
      <ExerciseTabs
        initialTab={tab}
        name={ex.name}
        type={ex.type}
        units={units}
        points={points}
        sessions={sessions.slice(0, 100)}
        records={records}
        year={today.slice(0, 4)}
        instructions={ex.instructions ?? []}
      />
    </>
  );
}
