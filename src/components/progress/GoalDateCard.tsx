import { CalendarClock, TrendingDown, TrendingUp } from "lucide-react";
import { DISCLAIMER } from "@/lib/config";
import { describeGoalChange, formatGoalDate } from "@/lib/progress/goalDate";
import type { GoalView } from "@/lib/progress/goalProjection.server";
import { bodyWeightDelta, formatBodyWeight, type WeightUnit } from "@/lib/units";
import { cn } from "@/lib/utils";

/** The goal date as it stands today, why it moved, and (optionally) how it has changed. */
export function GoalDateCard({ view, showHistory = false, unit = "kg" }: { view: GoalView; showHistory?: boolean; unit?: WeightUnit }) {
  const p = view.projection;
  const later = p.deltaDays !== null && p.deltaDays >= 3;
  const sooner = p.deltaDays !== null && p.deltaDays <= -3;
  // Only show days when the projected date actually changed.
  const changes = view.history.filter((h, i, all) => i === all.length - 1 || h.target_date !== all[i + 1].target_date).slice(0, 6);

  return (
    <section className="grid gap-2 rounded-xl border bg-card p-4" aria-labelledby="goal-h">
      <h2 id="goal-h" className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <CalendarClock className="size-4" aria-hidden /> Goal date
      </h2>
      <p className="flex items-baseline gap-2">
        <span className="text-2xl font-semibold tabular-nums">{p.reached ? "Reached" : p.targetDate ? formatGoalDate(p.targetDate) : "Not at this pace"}</span>
        {p.deltaDays !== null && Math.abs(p.deltaDays) >= 3 && (
          <span className={cn("flex items-center gap-0.5 text-sm font-medium", later ? "text-amber-600 dark:text-amber-400" : "text-emerald-600 dark:text-emerald-400")}>
            {later ? <TrendingUp className="size-4" aria-hidden /> : <TrendingDown className="size-4" aria-hidden />}
            {later ? "+" : "−"}
            {Math.abs(p.deltaDays)} days
          </span>
        )}
      </p>
      {/* The big date is already shown, so drop it from the "on pace" sentence. */}
      <p className="text-sm">{describeGoalChange(p, view.originalTargetDate, unit).replace(/^Goal date: [^.→]+\. /, "")}</p>
      <p className="text-xs text-muted-foreground">
        Pace {bodyWeightDelta(p.rateKgPerWeek, unit)} {unit}/week toward {formatBodyWeight(p.targetWeightKg, unit)} ·{" "}
        {p.basis === "plan" ? "from your plan (log food to personalise)" : p.basis === "energy" ? "from food and activity you logged" : "from your logs and weigh-ins"}
        {sooner && " · ahead of plan"}
      </p>
      {showHistory && changes.length > 1 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">How it has changed</summary>
          <ul className="mt-2 grid gap-1 tabular-nums">
            {changes.map((h) => (
              <li key={h.projected_on} className="flex justify-between gap-3">
                <span className="text-muted-foreground">{formatGoalDate(h.projected_on)}</span>
                <span>{h.target_date ? formatGoalDate(h.target_date) : "not reachable"}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-xs text-muted-foreground">{DISCLAIMER}</p>
    </section>
  );
}
