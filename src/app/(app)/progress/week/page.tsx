import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Activity, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Dumbbell, Ruler, Scale, Utensils } from "lucide-react";
import { AdjustmentCard } from "@/components/ai/AdjustmentCard";
import { PageSkeleton } from "@/components/PageSkeleton";
import { buttonVariants } from "@/components/ui/button";
import { StatGrid, StatTile } from "@/components/ui/stat";
import { cn } from "@/lib/utils";
import { requireUser } from "@/lib/auth/session";
import { bodyWeightDelta, formatBodyWeight } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { aiConfigured } from "@/lib/ai/config";
import { DISCLAIMER } from "@/lib/config";
import { addDays } from "@/lib/nutrition";
import { mondayOf } from "@/lib/progress/weekly";
import { getWeekSummary } from "@/lib/progress/weekly.server";
import { getUserToday } from "@/lib/time/server";
import { ExplainWeek } from "./ExplainWeek";

export const metadata: Metadata = { title: "Weekly check-in" };
const fmtDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const signed = (n: number, unit: string) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n)} ${unit}`;

export default function WeekPage({ searchParams }: PageProps<"/progress/week">) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {/* The title sits in the week switcher below (it depends on the week), so the back link stands alone here. */}
      <Link href="/progress" className="-mb-5 -ml-2 inline-flex h-11 w-fit items-center gap-1 rounded-lg px-2 text-sm font-medium text-muted-foreground transition-colors duration-(--dur-fast) hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Progress
      </Link>
      <Suspense fallback={<PageSkeleton variant="stats" />}>
        <WeekContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function WeekContent({ searchParams }: { searchParams: PageProps<"/progress/week">["searchParams"] }) {
  const [{ supabase, userId }, today, params] = await Promise.all([requireUser(), getUserToday(), searchParams]);
  const thisWeek = mondayOf(today);
  const asked = typeof params.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(params.week) ? mondayOf(params.week) : thisWeek;
  const weekStart = asked > thisWeek || asked < addDays(thisWeek, -364) ? thisWeek : asked;
  const [data, units] = await Promise.all([getWeekSummary(supabase, userId, weekStart, today), getUnits(supabase, userId)]);

  if (!data) {
    return (
      <p className="text-sm text-muted-foreground">
        <Link href="/onboarding" className="font-medium text-brand-text underline underline-offset-4">
          Set up your plan
        </Link>{" "}
        to get a weekly check-in.
      </p>
    );
  }
  const { summary: s } = data;
  const prev = addDays(weekStart, -7);
  const next = addDays(weekStart, 7);

  const tiles = [
    {
      icon: Utensils,
      label: "Calories",
      value: s.food.avgKcal === null ? "–" : `${s.food.avgKcal.toLocaleString("en-US")} kcal`,
      detail: s.food.avgKcal === null ? "nothing logged" : `target ${s.food.avgTarget.toLocaleString("en-US")} · ${s.food.daysLogged}/${s.food.daysCounted} days${!s.range.complete && s.range.days > 1 ? " before today" : ""}`,
    },
    {
      icon: Utensils,
      label: "Protein",
      value: s.food.avgProtein === null ? "–" : `${s.food.avgProtein} g`,
      detail: `target ${s.food.proteinTarget} g`,
    },
    { icon: Dumbbell, label: "Workouts", value: `${s.training.done} of ${s.training.planned}`, detail: s.training.names.join(", ") || "none yet" },
    {
      icon: Scale,
      label: "Weight (avg)",
      value: s.weight.avgKg === null ? "–" : formatBodyWeight(s.weight.avgKg, units.weight),
      detail: s.weight.changeKg === null ? `${s.weight.weighIns} ${s.weight.weighIns === 1 ? "weigh-in" : "weigh-ins"}` : `${signed(Number(bodyWeightDelta(s.weight.changeKg, units.weight, 1)), units.weight)} vs last week`,
    },
    {
      icon: Activity,
      label: "Active energy",
      value: s.activity.avgActiveKcal === null ? "–" : `${s.activity.avgActiveKcal} kcal`,
      detail: s.activity.days ? `a day, from Apple Health` : "no Health data",
    },
    ...(s.waist ? [{ icon: Ruler, label: "Waist", value: `${s.waist.cm} cm`, detail: s.waist.changeCm === null ? "first entry" : `${signed(s.waist.changeCm, "cm")} since last` }] : []),
  ];

  return (
    <>
      <header className="flex items-center justify-between gap-2">
        <Link href={`/progress/week?week=${prev}`} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "text-muted-foreground")} aria-label="Previous week">
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <div className="min-w-0 text-center">
          <h1 className="type-title truncate">{weekStart === thisWeek ? "This week" : "Weekly check-in"}</h1>
          <p className="text-sm text-muted-foreground tabular-nums">
            {fmtDay(s.range.start)} – {fmtDay(addDays(weekStart, 6))}
            {!s.range.complete && ` · so far (${s.range.days} ${s.range.days === 1 ? "day" : "days"})`}
          </p>
        </div>
        {weekStart < thisWeek ? (
          <Link href={`/progress/week?week=${next}`} className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "text-muted-foreground")} aria-label="Next week">
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        ) : (
          <span className="size-11 shrink-0" aria-hidden />
        )}
      </header>

      <StatGrid className="sm:grid-cols-3">
        {tiles.map((t) => (
          <StatTile key={t.label} surface="card" icon={<t.icon aria-hidden />} label={t.label} value={t.value} hint={t.detail} />
        ))}
      </StatGrid>

      {(s.wins.length > 0 || s.watch.length > 0) && (
        <section className="grid gap-3 rounded-2xl border border-border/70 bg-card p-4 text-sm shadow-card" aria-label="How the week went">
          {s.wins.length > 0 && (
            <ul className="grid gap-2.5">
              {s.wins.map((w) => (
                <li key={w} className="flex gap-2.5">
                  <CircleCheck className="mt-0.5 size-4 shrink-0 text-success-text" aria-label="Went well" /> <span className="min-w-0">{w}</span>
                </li>
              ))}
            </ul>
          )}
          {s.watch.length > 0 && (
            <ul className="grid gap-2.5">
              {s.watch.map((w) => (
                <li key={w} className="flex gap-2.5">
                  <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning-text" aria-label="To watch" /> <span className="min-w-0">{w}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {weekStart >= addDays(thisWeek, -7) && <AdjustmentCard unit={units.weight} />}
      <ExplainWeek weekStart={weekStart} available={aiConfigured()} />
      <p className="text-center text-[13px] leading-[18px] text-muted-foreground">{DISCLAIMER}</p>
    </>
  );
}
