import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Trophy } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { MuscleSplit } from "@/components/workout/stats/MuscleSplit";
import { requireUser } from "@/lib/auth/session";
import { getUserToday } from "@/lib/time/server";
import { formatVolume, kgToUnit, type WeightUnit } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { monthSchema } from "@/lib/validation/workout";
import { formatHours, monthlyReport, monthRange, shiftMonth, type MonthSummary } from "@/lib/workouts/stats";
import { getStatsData } from "@/lib/workouts/statsQueries";

export const metadata: Metadata = { title: "Monthly report" };

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export default function ReportPage({ searchParams }: PageProps<"/workout/stats/report">) {
  return (
    <div className="grid gap-5">
      <Link href="/workout/stats" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Statistics
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <ReportContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

function change(key: keyof MonthSummary, delta: number, unit: WeightUnit): string {
  if (delta === 0) return "same as last month";
  const sign = delta > 0 ? "+" : "−";
  const abs = Math.abs(delta);
  const text =
    key === "durationSeconds" ? formatHours(abs) : key === "volumeKg" ? `${Math.round(kgToUnit(abs, unit)).toLocaleString("en-US")} ${unit}` : abs.toLocaleString("en-US");
  return `${sign}${text} vs last month`;
}

async function ReportContent({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { supabase, userId } = await requireUser();
  const today = await getUserToday();
  const thisMonth = today.slice(0, 7);
  const parsed = monthSchema.safeParse(sp.month);
  const month = parsed.success && parsed.data <= thisMonth ? parsed.data : thisMonth;
  // All history up to the month's end, so records are judged against everything before.
  const [{ workouts, sets, lookup }, units] = await Promise.all([getStatsData(supabase, { to: monthRange(month).to }), getUnits(supabase, userId)]);
  const r = monthlyReport(month, workouts, sets, lookup);
  const tiles: [keyof MonthSummary, string, string][] = [
    ["workouts", "Workouts", String(r.current.workouts)],
    ["durationSeconds", "Time", formatHours(r.current.durationSeconds)],
    ["volumeKg", "Volume", formatVolume(r.current.volumeKg, units.weight)],
    ["sets", "Sets", String(r.current.sets)],
    ["records", "Records", String(r.current.records)],
  ];
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);

  return (
    <div className="grid gap-5">
      <header className="flex items-center justify-between gap-2">
        <Link href={`/workout/stats/report?month=${prev}`} className="grid size-10 place-items-center rounded-full hover:bg-muted" aria-label={`Previous month, ${monthName(prev)}`}>
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <h1 className="text-xl font-semibold tracking-tight">{monthName(month)}</h1>
        {next <= thisMonth ? (
          <Link href={`/workout/stats/report?month=${next}`} className="grid size-10 place-items-center rounded-full hover:bg-muted" aria-label={`Next month, ${monthName(next)}`}>
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        ) : (
          <span className="size-10" aria-hidden />
        )}
      </header>

      {r.current.workouts === 0 && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No finished workouts this month.</p>}

      <dl className="grid grid-cols-2 gap-3">
        {tiles.map(([key, label, value]) => (
          <div key={key} className="rounded-xl border bg-card p-3">
            <dt className="flex items-center gap-1 text-xs text-muted-foreground">
              {key === "records" && <Trophy className="size-3 text-amber-500" aria-hidden />} {label}
            </dt>
            <dd className="text-lg font-semibold tabular-nums">{value}</dd>
            <dd className="text-xs text-muted-foreground">{change(key, r.change[key], units.weight)}</dd>
          </div>
        ))}
      </dl>

      {r.topExercises.length > 0 && (
        <section className="grid gap-2">
          <h2 className="font-semibold">Top exercises</h2>
          <ol className="divide-y overflow-hidden rounded-xl border bg-card text-sm">
            {r.topExercises.map((t, i) => (
              <li key={t.slug}>
                <Link href={`/workout/exercises/${t.slug}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted/50">
                  <span className="w-4 text-muted-foreground tabular-nums">{i + 1}</span>
                  <span className="flex-1 font-medium">{t.name}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {t.sets} sets · {t.workouts} {t.workouts === 1 ? "workout" : "workouts"}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className="grid gap-3 rounded-xl border bg-card p-4">
        <h2 className="font-semibold">Muscle split</h2>
        <MuscleSplit muscles={r.muscles} empty="No working sets this month." />
        <p className="text-xs text-muted-foreground">
          Working sets; ½ set for each helping muscle. Records count each new best (weight, estimated 1RM, set volume, reps, time, distance or pace) once per exercise
          per workout.
        </p>
      </section>
    </div>
  );
}
