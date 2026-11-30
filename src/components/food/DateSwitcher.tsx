import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { dayLabel } from "@/lib/food/dates";
import { addDays } from "@/lib/nutrition";
import { cn } from "@/lib/utils";

export function DateSwitcher({ date, today }: { date: string; today: string }) {
  const prev = addDays(date, -1);
  const next = addDays(date, 1);
  const canGoNext = next <= addDays(today, 1);
  const btn = "grid size-10 place-items-center rounded-full border bg-card transition-colors hover:bg-muted";
  return (
    <nav aria-label="Choose day" className="flex items-center justify-between gap-3">
      <Link href={`/food?date=${prev}`} className={btn} aria-label={`Previous day, ${dayLabel(prev, today)}`}>
        <ChevronLeft className="size-5" aria-hidden />
      </Link>
      <div className="text-center">
        <p className="text-lg font-semibold">{dayLabel(date, today)}</p>
        {date !== today && (
          <Link href="/food" className="text-sm text-muted-foreground underline underline-offset-4">
            Back to today
          </Link>
        )}
      </div>
      {canGoNext ? (
        <Link href={`/food?date=${next}`} className={btn} aria-label={`Next day, ${dayLabel(next, today)}`}>
          <ChevronRight className="size-5" aria-hidden />
        </Link>
      ) : (
        <span className={cn(btn, "pointer-events-none opacity-40")} aria-hidden>
          <ChevronRight className="size-5" />
        </span>
      )}
    </nav>
  );
}
