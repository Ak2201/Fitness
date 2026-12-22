import { CalendarClock, TrendingDown, TrendingUp } from "lucide-react";
import { DISCLAIMER } from "@/lib/config";
import { describeGoalChange, formatGoalDate } from "@/lib/progress/goalDate";
import type { GoalView } from "@/lib/progress/goalProjection.server";
import { bodyWeightDelta, formatBodyWeight, type WeightUnit } from "@/lib/units";
import { cn } from "@/lib/utils";
import { DisclosureSummary } from "./Disclosure";

/** The goal date as it stands today, why it moved, and (optionally) how it has changed. */
export function GoalDateCard({ view, showHistory = false, unit = "kg" }: { view: GoalView; showHistory?: boolean; unit?: WeightUnit }) {
  const p = view.projection;
  const later = p.deltaDays !== null && p.deltaDays >= 3;
  const sooner = p.deltaDays !== null && p.deltaDays <= -3;
  // Only show days when the projected date actually changed.
  const changes = view.history.filter((h, i, all) => i === all.length - 1 || h.target_date !== all[i + 1].target_date).slice(0, 6);

  const hero = showHistory;

  return (
    <section
      className={cn("grid gap-2 border border-border/70 bg-card text-card-foreground", hero ? "rounded-3xl p-5 shadow-raised" : "rounded-2xl p-4 shadow-card")}
      aria-labelledby="goal-h"
    >
      <h2 id="goal-h" className="type-overline flex items-center gap-1.5 text-muted-foreground">
        <CalendarClock className="size-3.5" aria-hidden /> Goal date
      </h2>
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className={hero ? "type-hero text-4xl" : "type-stat"}>{p.reached ? "Reached" : p.targetDate ? formatGoalDate(p.targetDate) : "Not at this pace"}</span>
        {p.deltaDays !== null && Math.abs(p.deltaDays) >= 3 && (
          <span className={cn("flex items-center gap-0.5 text-sm font-medium tabular-nums", later ? "text-warning-text" : "text-success-text")}>
            {later ? <TrendingUp className="size-4" aria-hidden /> : <TrendingDown className="size-4" aria-hidden />}
            {later ? "+" : "−"}
            {Math.abs(p.deltaDays)} days
          </span>
        )}
      </p>
      {/* The big date is already shown, so drop it from the "on pace" sentence. The dot only repeats what the words say. */}
      <p className="flex items-start gap-2 text-[15px] leading-5 font-medium">
        <span aria-hidden className={cn("mt-1.5 size-2 shrink-0 rounded-full", later ? "bg-warning" : sooner || p.reached ? "bg-success" : "bg-border-strong")} />
        <span className="min-w-0">{describeGoalChange(p, view.originalTargetDate, unit).replace(/^Goal date: [^.→]+\. /, "")}</span>
      </p>
      <p className="text-[13px] leading-[18px] text-muted-foreground">
        Pace {bodyWeightDelta(p.rateKgPerWeek, unit)} {unit}/week toward {formatBodyWeight(p.targetWeightKg, unit)} ·{" "}
        {p.basis === "plan" ? "from your plan (log food to personalise)" : p.basis === "energy" ? "from food and activity you logged" : "from your logs and weigh-ins"}
        {sooner && " · ahead of plan"}
      </p>
      {showHistory && changes.length > 1 && (
        <details className="group text-sm">
          <DisclosureSummary>How it has changed</DisclosureSummary>
          <ul className="mt-1 grid divide-y divide-border/70 tabular-nums">
            {changes.map((h) => (
              <li key={h.projected_on} className="flex justify-between gap-3 py-1.5">
                <span className="text-muted-foreground">{formatGoalDate(h.projected_on)}</span>
                <span>{h.target_date ? formatGoalDate(h.target_date) : "not reachable"}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-[13px] leading-[18px] text-muted-foreground">{DISCLAIMER}</p>
    </section>
  );
}
