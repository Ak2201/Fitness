import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Trophy } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { ExerciseChart } from "@/components/workout/ExerciseChart";
import { requireUser } from "@/lib/auth/session";
import { EXERCISES_BY_SLUG } from "@/lib/training/library";
import { exerciseSlugSchema } from "@/lib/validation/workout";
import { exercisePoints } from "@/lib/workouts/exerciseStats";
import { getExerciseHistory } from "@/lib/workouts/queries";

export const metadata: Metadata = { title: "Exercise" };
const label = (s: string) => s.replace(/_/g, " ");
const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export default function ExercisePage({ params }: PageProps<"/workout/exercises/[slug]">) {
  return (
    <div className="grid gap-5">
      <Link href="/workout/exercises" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Exercises
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <ExerciseContent params={params} />
      </Suspense>
    </div>
  );
}

async function ExerciseContent({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!exerciseSlugSchema.safeParse(slug).success) notFound();
  const { supabase } = await requireUser();

  const lib = EXERCISES_BY_SLUG.get(slug);
  const custom = lib
    ? null
    : (await supabase.from("exercises").select("name, primary_muscle, equipment, instructions").eq("slug", slug).maybeSingle()).data;
  if (!lib && !custom) notFound();
  const ex = lib
    ? { name: lib.name, muscle: lib.primaryMuscle, equipment: lib.equipment, instructions: lib.instructions }
    : { name: custom!.name, muscle: custom!.primary_muscle, equipment: custom!.equipment, instructions: custom!.instructions };

  const { history, bests } = await getExerciseHistory(supabase, [slug], null, 60);
  const sessions = history.get(slug) ?? [];
  const points = exercisePoints(sessions);
  const best = bests.get(slug);

  return (
    <div className="grid gap-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{ex.name}</h1>
        <p className="text-sm text-muted-foreground capitalize">
          {label(ex.muscle)} · {label(ex.equipment)}
          {!lib && " · your exercise"}
        </p>
      </header>

      {best && (best.heaviestKg !== null || best.bestE1RM !== null) && (
        <section className="grid grid-cols-3 gap-3">
          {[
            ["Heaviest", best.heaviestKg !== null ? `${best.heaviestKg} kg` : "–"],
            ["Best 1RM (est.)", best.bestE1RM !== null ? `${best.bestE1RM} kg` : "–"],
            ["Best set volume", best.bestSetVolume !== null ? `${best.bestSetVolume.toLocaleString("en-US")} kg` : "–"],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl border bg-card p-3">
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Trophy className="size-3 text-amber-500" aria-hidden /> {k}
              </p>
              <p className="text-base font-semibold tabular-nums">{v}</p>
            </div>
          ))}
        </section>
      )}

      <section className="grid gap-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Progress</h2>
        <ExerciseChart points={points} name={ex.name} />
      </section>

      {ex.instructions.length > 0 && (
        <section className="grid gap-2">
          <h2 className="font-semibold">How to do it</h2>
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            {ex.instructions.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </section>
      )}

      <section className="grid gap-2">
        <h2 className="font-semibold">History</h2>
        {sessions.length ? (
          <ul className="divide-y overflow-hidden rounded-xl border bg-card text-sm">
            {sessions.slice(0, 15).map((s) => (
              <li key={s.date + s.sets.length} className="flex justify-between gap-3 px-4 py-2.5">
                <span className="text-muted-foreground">{fmt(s.date)}</span>
                <span className="text-right tabular-nums">{s.sets.map((x) => `${x.weightKg}×${x.reps}`).join(", ")}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No sets logged yet.</p>
        )}
      </section>
    </div>
  );
}
