import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { dayLabel, type StripDay } from "@/lib/food/dates";
import { addDays } from "@/lib/nutrition";
import { cn } from "@/lib/utils";

/** Mon–Sun strip for picking a day, with a dot on days that have food logged. */
export function WeekStrip({ days, date, today }: { days: StripDay[]; date: string; today: string }) {
  const prevWeek = addDays(date, -7);
  const nextWeek = addDays(date, 7) > today ? today : addDays(date, 7);
  const lastShown = days[6].date;
  const arrow = "grid size-9 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";
  return (
    <nav aria-label="Choose day" className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/food?date=${prevWeek}`} className={arrow} aria-label="Previous week">
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <div className="text-center">
          <p className="text-lg font-semibold">{dayLabel(date, today)}</p>
          {date !== today && (
            <Link href="/food" className="text-xs font-medium text-brand-text">
              Back to today
            </Link>
          )}
        </div>
        {lastShown < today ? (
          <Link href={`/food?date=${nextWeek}`} className={arrow} aria-label="Next week">
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        ) : (
          <span className={cn(arrow, "pointer-events-none opacity-30")} aria-hidden>
            <ChevronRight className="size-5" />
          </span>
        )}
      </div>
      <ol className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const disabled = d.date > addDays(today, 1);
          const inner = (
            <>
              <span className={cn("text-[11px] font-medium", d.isSelected ? "text-brand-foreground/80" : "text-muted-foreground")}>{d.letter}</span>
              <span className="text-base font-semibold tabular-nums">{d.day}</span>
              <span aria-hidden className={cn("size-1.5 rounded-full", d.logged ? (d.isSelected ? "bg-brand-foreground" : "bg-brand") : "bg-transparent")} />
            </>
          );
          const cls = cn(
            "flex flex-col items-center gap-0.5 rounded-2xl py-1.5 transition-colors",
            d.isSelected ? "bg-brand text-brand-foreground" : d.isToday ? "ring-1 ring-brand/50" : "hover:bg-muted",
            disabled && "pointer-events-none opacity-35",
          );
          const label = `${dayLabel(d.date, today)}${d.logged ? ", food logged" : ""}`;
          return (
            <li key={d.date}>
              {disabled ? (
                <span className={cls} aria-label={label}>
                  {inner}
                </span>
              ) : (
                <Link href={d.date === today ? "/food" : `/food?date=${d.date}`} className={cls} aria-label={label} aria-current={d.isSelected ? "date" : undefined}>
                  {inner}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
