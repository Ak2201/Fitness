"use client";

import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { shortDate, TooltipBox } from "@/components/progress/ChartTooltip";
import { dateFromDay, dayNumber } from "@/lib/progress/chartData";
import { DEFAULT_UNITS, displayDistance, formatDuration, kgToUnit, M_PER_MI, type Units } from "@/lib/units";
import { CHART_METRICS, METRICS, type ExercisePoint, type MetricInfo } from "@/lib/workouts/exerciseStats";
import { formatSet, type TrackingType } from "@/lib/workouts/tracking";
import { cn } from "@/lib/utils";

const S1 = "var(--viz-series-1)";

/** A stored metric value → the number plotted in the user's units. */
function toDisplay(m: MetricInfo, v: number, units: Units): number {
  switch (m.kind) {
    case "weight":
      return Math.round(kgToUnit(v, units.weight) * 10) / 10;
    case "distance":
      return displayDistance(v, units.distance);
    case "pace":
      return Math.round(units.distance === "km" ? v : (v * M_PER_MI) / 1000);
    default:
      return v;
  }
}

function formatValue(m: MetricInfo, v: number, units: Units): string {
  switch (m.kind) {
    case "weight":
      return `${v.toLocaleString("en-US")} ${units.weight}`;
    case "distance":
      return `${v} ${units.distance}`;
    case "pace":
      return `${formatDuration(v)} /${units.distance}`;
    case "duration":
      return formatDuration(v);
    default:
      return `${v} reps`;
  }
}

/** One exercise over time; the metrics offered follow its tracking type (one series at a time). */
export function ExerciseChart({
  points,
  name,
  trackingType = "weight_reps",
  units = DEFAULT_UNITS,
}: {
  points: ExercisePoint[];
  name: string;
  trackingType?: TrackingType;
  units?: Units;
}) {
  const metrics = CHART_METRICS[trackingType].map((k) => METRICS[k]);
  const [key, setKey] = useState(() => metrics.find((m) => points.some((p) => p.values[m.key] !== null))?.key ?? metrics[0].key);
  const metric = metrics.find((m) => m.key === key) ?? metrics[0];
  const data = points.filter((p) => p.values[metric.key] !== null).map((p) => ({ ...p, t: dayNumber(p.date), v: toDisplay(metric, p.values[metric.key]!, units) }));
  if (points.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">Log this exercise in a workout to see your progress.</p>;
  const best = data.length ? (metric.lowerIsBetter ? Math.min(...data.map((d) => d.v)) : Math.max(...data.map((d) => d.v))) : null;
  const timeAxis = metric.kind === "duration" || metric.kind === "pace";
  const bestText = (p: ExercisePoint) => (p.best ? formatSet(trackingType, p.best, units) : "–");

  return (
    <figure className="grid gap-3">
      {metrics.length > 1 && (
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-muted p-1" role="group" aria-label="Chart metric">
          {metrics.map((m) => (
            <button
              key={m.key}
              type="button"
              onClick={() => setKey(m.key)}
              aria-pressed={key === m.key}
              className={cn("h-8 flex-1 shrink-0 rounded-md px-2 text-sm font-medium whitespace-nowrap transition-colors", key === m.key ? "bg-background shadow-sm" : "text-muted-foreground")}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}
      {best !== null && (
        <p className="text-sm text-muted-foreground">
          Best {metric.long.toLowerCase()}: <span className="font-medium text-foreground tabular-nums">{formatValue(metric, best, units)}</span>
        </p>
      )}
      <div
        className="h-56 w-full"
        role="img"
        aria-label={`${metric.long} for ${name} over ${data.length} workouts${best !== null ? `, best ${formatValue(metric, best, units)}` : ""}.`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -8 }}>
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis
              dataKey="t"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(t: number) => shortDate(dateFromDay(t))}
              tick={{ fill: "var(--viz-axis)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis
              domain={["auto", "auto"]}
              reversed={metric.lowerIsBetter === true && metric.kind === "pace"}
              tickFormatter={timeAxis ? (v: number) => formatDuration(v) : undefined}
              tick={{ fill: "var(--viz-axis)", fontSize: 12 }}
              axisLine={false}
              tickLine={false}
              width={timeAxis ? 56 : 48}
              allowDecimals={metric.kind === "distance"}
            />
            <Tooltip
              cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (ExercisePoint & { v: number }) | undefined;
                if (!active || !p) return null;
                return (
                  <TooltipBox
                    title={shortDate(p.date)}
                    rows={[
                      { label: metric.long, value: formatValue(metric, p.v, units) },
                      { label: "Best set", value: bestText(p) },
                    ]}
                  />
                );
              }}
            />
            <Line dataKey="v" stroke={S1} strokeWidth={2} dot={{ r: 4, fill: S1, stroke: "var(--card)", strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Show as table</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 font-medium">Date</th>
              <th className="py-1 font-medium">Best set</th>
              {metrics.map((m) => (
                <th key={m.key} className="py-1 font-medium">
                  {m.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((p) => (
              <tr key={p.date} className="border-t">
                <td className="py-1">{shortDate(p.date)}</td>
                <td className="py-1">{bestText(p)}</td>
                {metrics.map((m) => (
                  <td key={m.key} className="py-1">
                    {p.values[m.key] === null ? "–" : formatValue(m, toDisplay(m, p.values[m.key]!, units), units)}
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
