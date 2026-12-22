import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Dumbbell, Trophy } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageSkeleton } from "@/components/PageSkeleton";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StatGrid } from "@/components/ui/stat";
import { cardSurface, StatCell } from "@/components/workout/StatCell";
import { MuscleSplit } from "@/components/workout/stats/MuscleSplit";
import { requireUser } from "@/lib/auth/session";
import { getUserToday } from "@/lib/time/server";
import { formatVolume, kgToUnit, type WeightUnit } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { monthSchema } from "@/lib/validation/workout";
import { formatHours, monthlyReport, monthRange, shiftMonth, type MonthSummary } from "@/lib/workouts/stats";
import { getStatsData } from "@/lib/workouts/statsQueries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Monthly report" };

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export default function ReportPage({ searchParams }: PageProps<"/workout/stats/report">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      <Suspense fallback={<PageSkeleton variant="stats" />}>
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

  const monthNav = cn(buttonVariants({ variant: "ghost", size: "icon" }), "rounded-full text-muted-foreground");

  return (
    <>
      <PageHeader
        back={{ href: "/workout/stats", label: "Statistics" }}
        title={monthName(month)}
        actions={
          <>
            <Link href={`/workout/stats/report?month=${prev}`} className={monthNav} aria-label={`Previous month, ${monthName(prev)}`}>
              <ChevronLeft className="size-5" aria-hidden />
            </Link>
            {next <= thisMonth ? (
              <Link href={`/workout/stats/report?month=${next}`} className={monthNav} aria-label={`Next month, ${monthName(next)}`}>
                <ChevronRight className="size-5" aria-hidden />
              </Link>
            ) : (
              <span className="size-11" aria-hidden />
            )}
          </>
        }
      />

      {r.current.workouts === 0 && <EmptyState icon={Dumbbell}>No finished workouts this month.</EmptyState>}

      <StatGrid>
        {tiles.map(([key, label, value]) => (
          <StatCell
            key={key}
            label={label}
            icon={key === "records" ? <Trophy className="text-brand-text" aria-hidden /> : undefined}
            value={value}
            hint={
              <span className={cn("flex items-center gap-1", r.change[key] > 0 && "text-success-text")}>
                {r.change[key] > 0 && <ArrowUpRight className="size-3.5 shrink-0" aria-hidden />}
                {r.change[key] < 0 && <ArrowDownRight className="size-3.5 shrink-0" aria-hidden />}
                <span className="min-w-0">{change(key, r.change[key], units.weight)}</span>
              </span>
            }
          />
        ))}
      </StatGrid>

      {r.topExercises.length > 0 && (
        <section className="grid gap-3">
          <h2 className="text-base font-semibold">Top exercises</h2>
          <ol className={cn(cardSurface, "divide-y divide-border/70 overflow-hidden text-sm")}>
            {r.topExercises.map((t, i) => (
              <li key={t.slug}>
                <Link
                  href={`/workout/exercises/${t.slug}`}
                  className="flex min-h-12 items-center gap-3 px-4 py-2.5 transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:outline-offset-[-2px] active:bg-surface-3"
                >
                  <span className="w-4 shrink-0 text-muted-foreground tabular-nums">{i + 1}</span>
                  <span className="min-w-0 flex-1 text-[15px] leading-5 font-medium">{t.name}</span>
                  <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">
                    {t.sets} sets · {t.workouts} {t.workouts === 1 ? "workout" : "workouts"}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className={cn(cardSurface, "grid gap-4 p-4")}>
        <h2 className="text-base font-semibold">Muscle split</h2>
        <MuscleSplit muscles={r.muscles} empty="No working sets this month." />
        <p className="text-[13px] leading-[18px] text-muted-foreground">
          Working sets; ½ set for each helping muscle. Records count each new best (weight, estimated 1RM, set volume, reps, time, distance or pace) once per exercise
          per workout.
        </p>
      </section>
    </>
  );
}
