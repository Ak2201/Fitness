import Link from "next/link";
import { heatLevel, type FirstDay, type YearMonth } from "@/lib/workouts/stats";
import { cn } from "@/lib/utils";

/**
 * Twelve small month calendars for a year; each day is shaded by how many workouts were finished that day. Days are
 * too small to tap, so each month (its name and count) is the link, to that month in History. Hook-free.
 */

const HEAT = ["bg-surface-3", "bg-[color-mix(in_oklch,var(--brand)_35%,var(--brand-soft))]", "bg-[color-mix(in_oklch,var(--brand)_70%,var(--brand-soft))]", "bg-brand"];
const HEAT_TEXT = ["No workouts", "1 workout", "2 workouts", "3 or more"];
const LETTERS: Record<FirstDay, string[]> = { mon: ["M", "T", "W", "T", "F", "S", "S"], sun: ["S", "M", "T", "W", "T", "F", "S"] };

const monthShort = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
const monthLong = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export function YearHeatmap({ months, today, first }: { months: YearMonth[]; today: string; first: FirstDay }) {
  const thisMonth = today.slice(0, 7);
  return (
    <div className="grid gap-3">
      <ol className="grid grid-cols-3 gap-x-3 gap-y-4 sm:grid-cols-4" aria-label="Workouts each month">
        {months.map((m) => {
          const label = `${monthLong(m.month)}: ${m.workouts} ${m.workouts === 1 ? "workout" : "workouts"}`;
          const head = (
            <>
              <span className="font-semibold text-foreground">{monthShort(m.month)}</span>
              <span className="tabular-nums">{m.workouts}</span>
            </>
          );
          return (
            <li key={m.month} className="grid min-w-0 content-start gap-1">
              {m.month <= thisMonth ? (
                <Link
                  href={`/workout/history?month=${m.month}`}
                  aria-label={label}
                  className="-mx-1 flex min-h-11 items-center justify-between rounded-md px-1 text-xs text-muted-foreground transition-colors duration-(--dur-fast) hover:bg-surface-2"
                >
                  {head}
                </Link>
              ) : (
                <span className="flex min-h-11 items-center justify-between text-xs text-subtle">
                  <span className="contents" aria-hidden>
                    {head}
                  </span>
                  <span className="sr-only">{label}</span>
                </span>
              )}
              <div className="grid grid-cols-7 gap-[2px]" aria-hidden>
                {LETTERS[first].map((d, i) => (
                  <span key={`l${i}`} className="text-center text-[9px] leading-3 text-subtle">
                    {d}
                  </span>
                ))}
                {m.weeks.flat().map((day, i) =>
                  day ? (
                    <span
                      key={day.date}
                      title={`${day.date}: ${HEAT_TEXT[heatLevel(day.count)].toLowerCase()}`}
                      data-level={heatLevel(day.count)}
                      className={cn("aspect-square w-full rounded-[3px]", day.date > today ? "bg-surface-2" : HEAT[heatLevel(day.count)], day.date === today && "ring-1 ring-border-strong")}
                    />
                  ) : (
                    <span key={`x${i}`} />
                  ),
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <ul className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground" aria-label="Heat map key">
        {HEAT.map((c, i) => (
          <li key={i} className="flex items-center gap-1.5">
            <span className={cn("inline-block size-3 rounded-[3px] border border-foreground/15", c)} aria-hidden />
            {HEAT_TEXT[i]}
          </li>
        ))}
      </ul>
    </div>
  );
}
