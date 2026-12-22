"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { shortDate, TooltipBox } from "@/components/progress/ChartTooltip";
import { segmentedItem, segmentedList } from "@/components/ui/segmented";
import { kgToUnit, type WeightUnit } from "@/lib/units";
import { formatHours, type WeekTotals } from "@/lib/workouts/stats";
import { cn } from "@/lib/utils";

const S1 = "var(--viz-series-1)";
type Metric = "workouts" | "duration" | "volume" | "sets";
const METRICS: { key: Metric; label: string }[] = [
  { key: "workouts", label: "Workouts" },
  { key: "duration", label: "Duration" },
  { key: "volume", label: "Volume" },
  { key: "sets", label: "Sets" },
];

const hours = (s: number) => Math.round((s / 3600) * 10) / 10;

/** Workouts, time, volume or sets per week: one series at a time, picked with the toggle. */
export function WeeklyTotalsChart({ weeks, unit }: { weeks: WeekTotals[]; unit: WeightUnit }) {
  const [metric, setMetric] = useState<Metric>("workouts");
  const value = (w: WeekTotals) =>
    metric === "workouts" ? w.workouts : metric === "duration" ? hours(w.durationSeconds) : metric === "volume" ? Math.round(kgToUnit(w.volumeKg, unit)) : w.sets;
  const text = (w: WeekTotals, m: Metric = metric) =>
    m === "workouts"
      ? `${w.workouts} ${w.workouts === 1 ? "workout" : "workouts"}`
      : m === "duration"
        ? formatHours(w.durationSeconds)
        : m === "volume"
          ? `${Math.round(kgToUnit(w.volumeKg, unit)).toLocaleString("en-US")} ${unit}`
          : `${w.sets} sets`;
  const data = weeks.map((w) => ({ ...w, v: value(w) }));
  const name = METRICS.find((m) => m.key === metric)!.label;

  return (
    <figure className="grid gap-3">
      <div role="group" aria-label="Chart metric" className={segmentedList}>
        {METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            aria-pressed={metric === m.key}
            onClick={() => setMetric(m.key)}
            className={cn(segmentedItem(metric === m.key), "px-1")}
          >
            <span className="truncate">{m.label}</span>
          </button>
        ))}
      </div>
      <div className="h-48 w-full" role="img" aria-label={`${name} per week for the last ${weeks.length} weeks.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis dataKey="week" tickFormatter={shortDate} tick={{ fill: "var(--viz-axis)", fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={24} />
            <YAxis allowDecimals={metric === "duration"} tick={{ fill: "var(--viz-axis)", fontSize: 12 }} axisLine={false} tickLine={false} width={48} />
            <Tooltip
              cursor={{ fill: "var(--surface-2)" }}
              content={({ active, payload }) => {
                const w = payload?.[0]?.payload as WeekTotals | undefined;
                if (!active || !w) return null;
                return <TooltipBox title={`Week of ${shortDate(w.week)}`} rows={METRICS.map((m) => ({ label: m.label, value: text(w, m.key) }))} />;
              }}
            />
            <Bar dataKey="v" fill={S1} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center text-[13px] font-medium text-muted-foreground hover:text-foreground">Show as table</summary>
        <table className="mt-1 w-full text-left tabular-nums">
          <thead className="type-overline text-muted-foreground">
            <tr>
              <th className="py-1.5 pr-2 font-semibold">Week of</th>
              {METRICS.map((m) => (
                <th key={m.key} className="py-1.5 pr-2 font-semibold">
                  {m.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...weeks].reverse().map((w) => (
              <tr key={w.week} className="border-t border-border/70">
                <td className="py-1.5 pr-2">{shortDate(w.week)}</td>
                {METRICS.map((m) => (
                  <td key={m.key} className="py-1.5 pr-2">
                    {text(w, m.key)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
