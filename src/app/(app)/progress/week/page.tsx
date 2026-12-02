import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Activity, CheckCircle2, ChevronLeft, ChevronRight, CircleAlert, Dumbbell, Ruler, Scale, Utensils } from "lucide-react";
import { AdjustmentCard } from "@/components/ai/AdjustmentCard";
import { PageSkeleton } from "@/components/PageSkeleton";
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
    <div className="grid gap-5">
      <Link href="/progress" className="-mb-2 flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" aria-hidden /> Progress
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={4} />}>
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
        <Link href="/onboarding" className="underline">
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
        <Link href={`/progress/week?week=${prev}`} className="grid size-10 place-items-center rounded-full border" aria-label="Previous week">
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
        <div className="text-center">
          <h1 className="text-xl font-semibold tracking-tight">{weekStart === thisWeek ? "This week" : "Weekly check-in"}</h1>
          <p className="text-sm text-muted-foreground">
            {fmtDay(s.range.start)} – {fmtDay(addDays(weekStart, 6))}
            {!s.range.complete && ` · so far (${s.range.days} ${s.range.days === 1 ? "day" : "days"})`}
          </p>
        </div>
        {weekStart < thisWeek ? (
          <Link href={`/progress/week?week=${next}`} className="grid size-10 place-items-center rounded-full border" aria-label="Next week">
            <ChevronRight className="size-4" aria-hidden />
          </Link>
        ) : (
          <span className="size-10" aria-hidden />
        )}
      </header>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-xl border bg-card p-3">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <t.icon className="size-3.5" aria-hidden /> {t.label}
            </dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums">{t.value}</dd>
            <dd className="truncate text-xs text-muted-foreground">{t.detail}</dd>
          </div>
        ))}
      </dl>

      {(s.wins.length > 0 || s.watch.length > 0) && (
        <section className="grid gap-3 rounded-xl border bg-card p-4" aria-label="How the week went">
          {s.wins.length > 0 && (
            <ul className="grid gap-1.5 text-sm">
              {s.wins.map((w) => (
                <li key={w} className="flex gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-label="Went well" /> {w}
                </li>
              ))}
            </ul>
          )}
          {s.watch.length > 0 && (
            <ul className="grid gap-1.5 text-sm">
              {s.watch.map((w) => (
                <li key={w} className="flex gap-2">
                  <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-label="To watch" /> {w}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {weekStart >= addDays(thisWeek, -7) && <AdjustmentCard unit={units.weight} />}
      <ExplainWeek weekStart={weekStart} available={aiConfigured()} />
      <p className="text-center text-xs text-muted-foreground">{DISCLAIMER}</p>
    </>
  );
}
