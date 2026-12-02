"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, ComposedChart, LabelList, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { buildWeightSeries, dateFromDay, weightDomain, type Range, type WeightRow } from "@/lib/progress/chartData";
import type { WeighIn } from "@/lib/progress/weight";
import { displayBodyWeight, type WeightUnit } from "@/lib/units";
import { cn } from "@/lib/utils";
import { shortDate, TooltipBox } from "./ChartTooltip";

const S1 = "var(--viz-series-1)"; // weigh-ins
const S2 = "var(--viz-series-2)"; // 7-day average
const S3 = "var(--viz-series-3)"; // trend
const RANGES: { key: Range; label: string }[] = [
  { key: "30", label: "30 days" },
  { key: "90", label: "90 days" },
  { key: "all", label: "All" },
];

export function WeightChart({ entries, today, targetKg: targetStoredKg, unit = "kg" }: { entries: WeighIn[]; today: string; targetKg: number | null; unit?: WeightUnit }) {
  const [range, setRange] = useState<Range>("90");
  // The series maths is linear, so it runs on values already in the user's unit (storage stays kg).
  const shown = useMemo(() => entries.map((e) => ({ date: e.date, weightKg: displayBodyWeight(e.weightKg, unit) })), [entries, unit]);
  const targetKg = targetStoredKg === null ? null : displayBodyWeight(targetStoredKg, unit);
  const { rows, trend } = useMemo(() => buildWeightSeries(shown, range, today), [shown, range, today]);
  const domain = weightDomain(rows, targetKg);
  const last = rows.at(-1);

  return (
    <figure className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Legend: always shown for 2+ series; shape repeats the line style so identity isn't colour alone */}
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground" aria-label="Legend">
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block size-2 rounded-full" style={{ background: S1 }} /> Weigh-ins
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block w-4" style={{ borderTop: `2px solid ${S2}` }} /> 7-day average
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="inline-block w-4" style={{ borderTop: `2px dashed ${S3}` }} /> Trend
          </li>
        </ul>
        <div role="group" aria-label="Date range" className="flex gap-1 rounded-lg bg-muted p-0.5">
          {RANGES.map((r) => (
            <button
              key={r.key}
              type="button"
              aria-pressed={range === r.key}
              onClick={() => setRange(r.key)}
              className={cn("rounded-md px-2.5 py-1 text-xs font-medium", range === r.key ? "bg-background shadow-sm" : "text-muted-foreground")}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">No weigh-ins in this range yet.</p>
      ) : (
        <div className="h-64 w-full" role="img" aria-label={`Body weight chart: ${rows.length} weigh-ins, latest ${last?.weight} ${unit}, 7-day average ${last?.avg} ${unit}.`}>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 56, bottom: 0, left: -12 }}>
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
              <YAxis domain={domain} tick={{ fill: "var(--viz-axis)", fontSize: 12 }} axisLine={false} tickLine={false} width={44} unit="" allowDecimals={false} />
              {targetKg !== null && (
                <ReferenceLine
                  y={targetKg}
                  stroke="var(--viz-axis)"
                  strokeDasharray="2 4"
                  label={{ value: `Target ${targetKg} ${unit}`, position: "insideBottomRight", fill: "var(--viz-axis)", fontSize: 12 }}
                />
              )}
              <Tooltip
                cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
                content={({ active, payload }) => {
                  const row = payload?.[0]?.payload as WeightRow | undefined;
                  if (!active || !row) return null;
                  return (
                    <TooltipBox
                      title={shortDate(row.date)}
                      rows={[
                        { label: "Weigh-in", value: `${row.weight} ${unit}`, color: S1 },
                        { label: "7-day avg", value: `${row.avg} ${unit}`, color: S2 },
                        ...(row.trend !== null ? [{ label: "Trend", value: `${row.trend} ${unit}`, color: S3, dashed: true }] : []),
                      ]}
                    />
                  );
                }}
              />
              <Line dataKey="weight" stroke="none" dot={{ r: 4, fill: S1, stroke: "var(--card)", strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
              <Line dataKey="avg" stroke={S2} strokeWidth={2} dot={false} isAnimationActive={false}>
                <LabelList
                  dataKey="avg"
                  content={({ index, x, y }) =>
                    index === rows.length - 1 ? (
                      <text x={Number(x) + 6} y={Number(y)} dy={4} fontSize={12} fill="var(--foreground)">
                        avg
                      </text>
                    ) : null
                  }
                />
              </Line>
              {trend && <Line dataKey="trend" stroke={S3} strokeWidth={2} strokeDasharray="6 4" dot={false} connectNulls isAnimationActive={false} />}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {rows.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">Show as table</summary>
          <table className="mt-2 w-full text-left tabular-nums">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">Date</th>
                <th className="py-1 font-medium">Weight</th>
                <th className="py-1 font-medium">7-day avg</th>
              </tr>
            </thead>
            <tbody>
              {[...rows].reverse().map((r) => (
                <tr key={r.date} className="border-t">
                  <td className="py-1">{shortDate(r.date)}</td>
                  <td className="py-1">{r.weight} {unit}</td>
                  <td className="py-1">{r.avg} {unit}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </figure>
  );
}
