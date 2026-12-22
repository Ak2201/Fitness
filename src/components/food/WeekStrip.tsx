import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { dayLabel, type StripDay } from "@/lib/food/dates";
import { addDays } from "@/lib/nutrition";
import { cn } from "@/lib/utils";

/** Mon–Sun strip for picking a day, with a dot on days that have food logged. */
export function WeekStrip({ days, date, today }: { days: StripDay[]; date: string; today: string }) {
  const prevWeek = addDays(date, -7);
  const nextWeek = addDays(date, 7) > today ? today : addDays(date, 7);
  const lastShown = days[6].date;
  const arrow = buttonVariants({ variant: "ghost", size: "icon", className: "text-muted-foreground" });
  return (
    <nav aria-label="Choose day" className="grid gap-3">
      <div className="flex items-center justify-between gap-2">
        <Link href={`/food?date=${prevWeek}`} className={arrow} aria-label="Previous week">
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <div className="min-w-0 text-center">
          <h1 className="type-title truncate">{dayLabel(date, today)}</h1>
          {date !== today && (
            <Link href="/food" className="relative inline-flex min-h-6 items-center text-[13px] leading-[18px] font-medium text-brand-text after:absolute after:-inset-x-2 after:-inset-y-2.5">
              Back to today
            </Link>
          )}
        </div>
        {lastShown < today ? (
          <Link href={`/food?date=${nextWeek}`} className={arrow} aria-label="Next week">
            <ChevronRight className="size-5" aria-hidden />
          </Link>
        ) : (
          <span className={cn(arrow, "pointer-events-none opacity-45")} aria-hidden>
            <ChevronRight className="size-5" />
          </span>
        )}
      </div>
      <ol className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const disabled = d.date > addDays(today, 1);
          const inner = (
            <>
              <span className={cn("type-overline", d.isSelected ? "text-background/80" : d.isToday ? "text-brand-text" : "text-muted-foreground")}>{d.letter}</span>
              <span className="text-base font-semibold tabular-nums">{d.day}</span>
              <span aria-hidden className={cn("size-1.5 rounded-full", d.logged ? (d.isSelected ? "bg-background" : "bg-brand") : "bg-transparent")} />
            </>
          );
          const cls = cn(
            "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 transition-colors duration-(--dur-fast)",
            d.isSelected ? "bg-foreground text-background" : d.isToday ? "text-brand-text hover:bg-surface-2" : "hover:bg-surface-2",
            disabled && "pointer-events-none opacity-45",
          );
          const label = `${dayLabel(d.date, today)}${d.logged ? ", food logged" : ""}`;
          return (
            <li key={d.date} className="min-w-0">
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
