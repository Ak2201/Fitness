import Link from "next/link";
import { ChevronLeft, ChevronRight, PartyPopper } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { sectionActionLink } from "@/components/layout/SectionHeader";
import type { FirstDay, YearMonth } from "@/lib/workouts/stats";
import { cn } from "@/lib/utils";
import { cardSurface } from "../StatCell";
import { YearHeatmap } from "./YearHeatmap";

/** History's Year view: the year's workout days as a heat map, with year arrows and a link to the year in review. */
export function HistoryYearCard({ year, months, today, first, hasPrev }: { year: string; months: YearMonth[]; today: string; first: FirstDay; hasPrev: boolean }) {
  const prev = String(Number(year) - 1);
  const next = String(Number(year) + 1);
  const total = months.reduce((t, m) => t + m.workouts, 0);
  const nav = cn(buttonVariants({ variant: "ghost", size: "icon" }), "rounded-full text-muted-foreground");
  return (
    <section className={cn(cardSurface, "grid gap-2 p-3")} aria-label={`Calendar for ${year}`}>
      <div className="flex items-center justify-between">
        {hasPrev ? (
          <Link href={`/workout/history?view=year&year=${prev}`} className={nav} aria-label={`Previous year, ${prev}`}>
            <ChevronLeft className="size-5" aria-hidden />
          </Link>
        ) : (
          <span className="size-11" aria-hidden />
        )}
        <h2 className="text-base font-semibold">{year}</h2>
        {next <= today.slice(0, 4) ? (
          <Link href={`/workout/history?view=year&year=${next}`} className={nav} aria-label={`Next year, ${next}`}>
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        ) : (
          <span className="size-11" aria-hidden />
        )}
      </div>
      <YearHeatmap months={months} today={today} first={first} />
      <div className="flex flex-wrap items-center justify-between gap-x-3 border-t border-border/70 pt-1">
        <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
          {total} {total === 1 ? "workout" : "workouts"} in {year}
        </p>
        <Link href={`/workout/stats/year?year=${year}`} className={sectionActionLink}>
          <PartyPopper className="size-4" aria-hidden /> Year in review
        </Link>
      </div>
    </section>
  );
}
