import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, ChevronLeft, ChevronRight, Flame } from "lucide-react";
import { PageSkeleton } from "@/components/PageSkeleton";
import { HistoryList } from "@/components/workout/HistoryList";
import { requireUser } from "@/lib/auth/session";
import { getUserToday } from "@/lib/time/server";
import { DAY_SHORT } from "@/lib/training/schedule";
import { formatVolume } from "@/lib/units";
import { getUnits } from "@/lib/units/queries";
import { monthSchema } from "@/lib/validation/workout";
import { monthGrid, weekStreak } from "@/lib/workouts/calendar";
import { getRecentWorkouts, getWorkoutsBetween } from "@/lib/workouts/queries";
import { monthRange, shiftMonth } from "@/lib/workouts/stats";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Workout history" };

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export default function HistoryIndexPage({ searchParams }: PageProps<"/workout/history">) {
  return (
    <div className="grid gap-5">
      <Link href="/workout" className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden /> Workout
      </Link>
      <Suspense fallback={<PageSkeleton hero={false} cards={3} />}>
        <HistoryIndex searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function HistoryIndex({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { supabase, userId } = await requireUser();
  const today = await getUserToday();
  const thisMonth = today.slice(0, 7);
  const parsed = monthSchema.safeParse(sp.month);
  const month = parsed.success && parsed.data <= thisMonth ? parsed.data : thisMonth;
  const { from, to } = monthRange(month);
  const [items, units, recent] = await Promise.all([getWorkoutsBetween(supabase, from, to), getUnits(supabase, userId), getRecentWorkouts(supabase, 120)]);
  const streak = weekStreak(today, recent.map((w) => w.performed_on));
  const byDay = new Map<string, number>();
  for (const w of items) byDay.set(w.performedOn, (byDay.get(w.performedOn) ?? 0) + 1);
  const firstOn = new Map<string, string>();
  for (const w of [...items].reverse()) if (!firstOn.has(w.performedOn)) firstOn.set(w.performedOn, w.id);
  const prev = shiftMonth(month, -1);
  const next = shiftMonth(month, 1);
  const volume = items.reduce((t, w) => t + w.volumeKg, 0);

  return (
    <div className="grid gap-5">
      <div className="flex items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">History</h1>
        {streak > 0 && (
          <p className="flex items-center gap-1 text-sm font-medium text-orange-600 dark:text-orange-400">
            <Flame className="size-4" aria-hidden /> {streak} {streak === 1 ? "week" : "weeks"} in a row
          </p>
        )}
      </div>

      <section className="rounded-xl border bg-card p-3" aria-label={`Calendar for ${monthName(month)}`}>
        <div className="mb-2 flex items-center justify-between">
          <Link href={`/workout/history?month=${prev}`} className="grid size-10 place-items-center rounded-full hover:bg-muted" aria-label={`Previous month, ${monthName(prev)}`}>
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
          <h2 className="font-semibold">{monthName(month)}</h2>
          {next <= thisMonth ? (
            <Link href={`/workout/history?month=${next}`} className="grid size-10 place-items-center rounded-full hover:bg-muted" aria-label={`Next month, ${monthName(next)}`}>
              <ChevronRight className="size-5" aria-hidden />
            </Link>
          ) : (
            <span className="size-10" aria-hidden />
          )}
        </div>
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-medium text-muted-foreground">
          {DAY_SHORT.map((d) => (
            <span key={d}>{d.slice(0, 1)}</span>
          ))}
        </div>
        <div className="mt-1 grid grid-cols-7 gap-1">
          {monthGrid(month)
            .flat()
            .map((date, i) => {
              if (!date) return <span key={`x${i}`} aria-hidden />;
              const count = byDay.get(date) ?? 0;
              const cls = cn(
                "grid aspect-square place-items-center rounded-full text-xs tabular-nums",
                count ? "bg-primary font-semibold text-primary-foreground" : date > today ? "text-muted-foreground/40" : "text-muted-foreground",
                date === today && !count && "ring-2 ring-primary/50",
              );
              return count ? (
                <Link key={date} href={`/workout/history/${firstOn.get(date)}`} className={cls} aria-label={`${count} ${count === 1 ? "workout" : "workouts"} on ${date}`}>
                  {Number(date.slice(8))}
                </Link>
              ) : (
                <span key={date} className={cls} aria-hidden>
                  {Number(date.slice(8))}
                </span>
              );
            })}
        </div>
        <p className="mt-3 text-center text-sm text-muted-foreground">
          {items.length} {items.length === 1 ? "workout" : "workouts"} · {formatVolume(volume, units.weight)}
        </p>
      </section>

      {items.length > 0 ? (
        <HistoryList items={items} units={units} />
      ) : (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">No finished workouts in {monthName(month)}.</p>
      )}
    </div>
  );
}
