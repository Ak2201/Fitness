"use client";

import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dateFromDay, dayNumber } from "@/lib/progress/chartData";
import { shortDate, TooltipBox } from "./ChartTooltip";

const S1 = "var(--viz-series-1)";

export interface StrengthSeries {
  slug: string;
  name: string;
  points: { date: string; e1rm: number }[];
}

/** Best estimated 1RM per workout for one exercise (single series: the title names it, no legend). */
/** `series` values are already in `unit` (the user's weight unit). */
export function StrengthChart({ series, unit = "kg" }: { series: StrengthSeries[]; unit?: string }) {
  const [slug, setSlug] = useState(series[0]?.slug ?? "");
  const current = series.find((s) => s.slug === slug) ?? series[0];
  if (!current) {
    return <p className="py-6 text-center text-sm text-muted-foreground">Finish a workout to see your strength trend.</p>;
  }
  const data = current.points.map((p) => ({ ...p, t: dayNumber(p.date) }));
  const best = Math.max(...current.points.map((p) => p.e1rm));
  const change = Math.round((current.points.at(-1)!.e1rm - current.points[0].e1rm) * 10) / 10;

  return (
    <figure className="grid gap-3">
      <label className="grid gap-1.5 text-sm font-medium">
        Exercise
        <select
          value={current.slug}
          onChange={(e) => setSlug(e.target.value)}
          className="h-10 rounded-lg border border-input bg-background px-3 text-base font-normal"
        >
          {series.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      <p className="text-sm text-muted-foreground">
        Best <span className="font-medium text-foreground tabular-nums">{best} {unit}</span>
        {current.points.length > 1 && (
          <>
            {" · "}
            <span className="tabular-nums">
              {change >= 0 ? "+" : "−"}
              {Math.abs(change)} {unit} since {shortDate(current.points[0].date)}
            </span>
          </>
        )}
      </p>
      <div className="h-56 w-full" role="img" aria-label={`Estimated one-rep max for ${current.name}: best ${best} ${unit} over ${current.points.length} workouts.`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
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
            <YAxis domain={["dataMin - 5", "dataMax + 5"]} tick={{ fill: "var(--viz-axis)", fontSize: 12 }} axisLine={false} tickLine={false} width={44} allowDecimals={false} />
            <Tooltip
              cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as { date: string; e1rm: number } | undefined;
                if (!active || !p) return null;
                return <TooltipBox title={shortDate(p.date)} rows={[{ label: "Estimated 1RM", value: `${p.e1rm} ${unit}` }]} />;
              }}
            />
            <Line dataKey="e1rm" stroke={S1} strokeWidth={2} dot={{ r: 4, fill: S1, stroke: "var(--card)", strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Show as table</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 font-medium">Date</th>
              <th className="py-1 font-medium">Estimated 1RM</th>
            </tr>
          </thead>
          <tbody>
            {[...current.points].reverse().map((p) => (
              <tr key={p.date} className="border-t">
                <td className="py-1">{shortDate(p.date)}</td>
                <td className="py-1">
                  {p.e1rm} {unit}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
