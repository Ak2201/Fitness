"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { TooltipBox } from "@/components/progress/ChartTooltip";
import { segmentedItem, segmentedList } from "@/components/ui/segmented";
import { kgToUnit, type WeightUnit } from "@/lib/units";
import { formatHours, type MonthTotals } from "@/lib/workouts/stats";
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
const monthShort = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" });
const monthLong = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });

/** Workouts, time, volume or sets in each month of a year: one series at a time, with a table view. */
export function YearMonthsChart({ months, unit }: { months: MonthTotals[]; unit: WeightUnit }) {
  const [metric, setMetric] = useState<Metric>("workouts");
  const value = (m: MonthTotals) =>
    metric === "workouts" ? m.workouts : metric === "duration" ? hours(m.durationSeconds) : metric === "volume" ? Math.round(kgToUnit(m.volumeKg, unit)) : m.sets;
  const text = (m: MonthTotals, k: Metric = metric) =>
    k === "workouts"
      ? `${m.workouts} ${m.workouts === 1 ? "workout" : "workouts"}`
      : k === "duration"
        ? formatHours(m.durationSeconds)
        : k === "volume"
          ? `${Math.round(kgToUnit(m.volumeKg, unit)).toLocaleString("en-US")} ${unit}`
          : `${m.sets} sets`;
  const data = months.map((m) => ({ ...m, v: value(m) }));
  const name = METRICS.find((m) => m.key === metric)!.label;

  return (
    <figure className="grid gap-3">
      <div role="group" aria-label="Chart metric" className={segmentedList}>
        {METRICS.map((m) => (
          <button key={m.key} type="button" aria-pressed={metric === m.key} onClick={() => setMetric(m.key)} className={cn(segmentedItem(metric === m.key), "px-1")}>
            <span className="truncate">{m.label}</span>
          </button>
        ))}
      </div>
      <div className="h-48 w-full" role="img" aria-label={`${name} in each month.`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -16 }} barCategoryGap={3}>
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis dataKey="month" tickFormatter={(m: string) => monthShort(m).slice(0, 1)} tick={{ fill: "var(--viz-axis)", fontSize: 12 }} axisLine={false} tickLine={false} interval={0} />
            <YAxis allowDecimals={metric === "duration"} tick={{ fill: "var(--viz-axis)", fontSize: 12 }} axisLine={false} tickLine={false} width={48} />
            <Tooltip
              cursor={{ fill: "var(--surface-2)" }}
              content={({ active, payload }) => {
                const m = payload?.[0]?.payload as MonthTotals | undefined;
                if (!active || !m) return null;
                return <TooltipBox title={monthLong(m.month)} rows={METRICS.map((x) => ({ label: x.label, value: text(m, x.key) }))} />;
              }}
            />
            <Bar dataKey="v" name={name} fill={S1} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center text-[13px] font-medium text-muted-foreground hover:text-foreground">Show as table</summary>
        <div className="overflow-x-auto">
          <table className="mt-1 w-full text-left tabular-nums">
            <thead className="type-overline text-muted-foreground">
              <tr>
                <th className="py-1.5 pr-2 font-semibold">Month</th>
                {METRICS.map((m) => (
                  <th key={m.key} className="py-1.5 pr-2 font-semibold">
                    {m.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month} className="border-t border-border/70">
                  <td className="py-1.5 pr-2">{monthShort(m.month)}</td>
                  {METRICS.map((x) => (
                    <td key={x.key} className="py-1.5 pr-2">
                      {text(m, x.key)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
