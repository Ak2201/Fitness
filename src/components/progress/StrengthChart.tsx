"use client";

import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dateFromDay, dayNumber } from "@/lib/progress/chartData";
import { Dumbbell } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { NativeSelect } from "@/components/ui/select";
import { shortDate, TooltipBox } from "./ChartTooltip";
import { chartBox, dataTable, DisclosureSummary } from "./Disclosure";
import { lastDot } from "./lastDot";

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
    return (
      <EmptyState icon={Dumbbell} compact>
        Finish a workout to see your strength trend.
      </EmptyState>
    );
  }
  const data = current.points.map((p) => ({ ...p, t: dayNumber(p.date) }));
  const best = Math.max(...current.points.map((p) => p.e1rm));
  const change = Math.round((current.points.at(-1)!.e1rm - current.points[0].e1rm) * 10) / 10;

  return (
    <figure className="grid gap-3">
      <label className="grid gap-1.5 text-sm font-medium">
        Exercise
        <NativeSelect value={current.slug} onChange={(e) => setSlug(e.target.value)} className="font-normal">
          {series.map((s) => (
            <option key={s.slug} value={s.slug}>
              {s.name}
            </option>
          ))}
        </NativeSelect>
      </label>
      <p className="text-sm text-muted-foreground">
        Best <span className="font-semibold text-foreground tabular-nums">{best} {unit}</span>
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
      <div className={chartBox} role="img" aria-label={`Estimated one-rep max for ${current.name}: best ${best} ${unit} over ${current.points.length} workouts.`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -12 }}>
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis
              dataKey="t"
              type="number"
              domain={["dataMin", "dataMax"]}
              tickFormatter={(t: number) => shortDate(dateFromDay(t))}
              tick={{ fill: "var(--viz-axis)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis domain={["dataMin - 5", "dataMax + 5"]} tick={{ fill: "var(--viz-axis)", fontSize: 11 }} axisLine={false} tickLine={false} width={44} allowDecimals={false} />
            <Tooltip
              cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as { date: string; e1rm: number } | undefined;
                if (!active || !p) return null;
                return <TooltipBox title={shortDate(p.date)} rows={[{ label: "Estimated 1RM", value: `${p.e1rm} ${unit}` }]} />;
              }}
            />
            <Line dataKey="e1rm" stroke={S1} strokeWidth={2} dot={lastDot(data.length, S1)} activeDot={{ r: 4 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="group">
        <DisclosureSummary>Show as table</DisclosureSummary>
        <table className={dataTable}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Estimated 1RM</th>
            </tr>
          </thead>
          <tbody>
            {[...current.points].reverse().map((p) => (
              <tr key={p.date}>
                <td>{shortDate(p.date)}</td>
                <td>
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
