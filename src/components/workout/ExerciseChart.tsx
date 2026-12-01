"use client";

import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { shortDate, TooltipBox } from "@/components/progress/ChartTooltip";
import { dateFromDay, dayNumber } from "@/lib/progress/chartData";
import type { ExercisePoint } from "@/lib/workouts/exerciseStats";
import { cn } from "@/lib/utils";

const S1 = "var(--viz-series-1)";
const METRICS = [
  { key: "e1rm", label: "Est. 1RM", unit: "kg", long: "Estimated one-rep max" },
  { key: "heaviestKg", label: "Heaviest", unit: "kg", long: "Heaviest weight" },
  { key: "volumeKg", label: "Volume", unit: "kg", long: "Session volume" },
] as const;
type Key = (typeof METRICS)[number]["key"];

/** One exercise over time; switch between estimated 1RM, heaviest weight and volume (one series at a time). */
export function ExerciseChart({ points, name }: { points: ExercisePoint[]; name: string }) {
  const [key, setKey] = useState<Key>(points.some((p) => p.e1rm !== null) ? "e1rm" : "volumeKg");
  const metric = METRICS.find((m) => m.key === key)!;
  const data = points.filter((p) => p[key] !== null).map((p) => ({ ...p, t: dayNumber(p.date), v: p[key] as number }));
  if (points.length === 0) return <p className="py-6 text-center text-sm text-muted-foreground">Log this exercise in a workout to see your progress.</p>;
  const best = data.length ? Math.max(...data.map((d) => d.v)) : null;

  return (
    <figure className="grid gap-3">
      <div className="flex gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Chart metric">
        {METRICS.map((m) => (
          <button
            key={m.key}
            type="button"
            onClick={() => setKey(m.key)}
            aria-pressed={key === m.key}
            className={cn("h-8 flex-1 rounded-md text-sm font-medium transition-colors", key === m.key ? "bg-background shadow-sm" : "text-muted-foreground")}
          >
            {m.label}
          </button>
        ))}
      </div>
      {best !== null && (
        <p className="text-sm text-muted-foreground">
          Best {metric.long.toLowerCase()}: <span className="font-medium text-foreground tabular-nums">{best.toLocaleString("en-US")} {metric.unit}</span>
        </p>
      )}
      <div className="h-56 w-full" role="img" aria-label={`${metric.long} for ${name} over ${data.length} workouts${best !== null ? `, best ${best} ${metric.unit}` : ""}.`}>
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
            <YAxis domain={["auto", "auto"]} tick={{ fill: "var(--viz-axis)", fontSize: 12 }} axisLine={false} tickLine={false} width={48} allowDecimals={false} />
            <Tooltip
              cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as (ExercisePoint & { v: number }) | undefined;
                if (!active || !p) return null;
                return (
                  <TooltipBox
                    title={shortDate(p.date)}
                    rows={[
                      { label: metric.long, value: `${p.v.toLocaleString("en-US")} ${metric.unit}` },
                      { label: "Best set", value: p.bestSet },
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
              <th className="py-1 font-medium">Est. 1RM</th>
              <th className="py-1 font-medium">Volume</th>
            </tr>
          </thead>
          <tbody>
            {[...points].reverse().map((p) => (
              <tr key={p.date} className="border-t">
                <td className="py-1">{shortDate(p.date)}</td>
                <td className="py-1">{p.bestSet}</td>
                <td className="py-1">{p.e1rm === null ? "–" : `${p.e1rm} kg`}</td>
                <td className="py-1">{p.volumeKg.toLocaleString("en-US")} kg</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
