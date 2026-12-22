"use client";

import { ChartLine } from "lucide-react";
import { useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { shortDate, TooltipBox } from "@/components/progress/ChartTooltip";
import { Chip, chipRowWrap } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import type { Muscle } from "@/lib/training/library";
import type { WeekMuscleSets } from "@/lib/workouts/stats";
import { muscleName } from "./MuscleSplit";

/** Validated series tokens; up to three muscles are compared at once (colour follows the chip order). */
const COLORS = ["var(--viz-series-1)", "var(--viz-series-2)", "var(--viz-series-3)"];
const DASH = [undefined, "6 3", "2 3"];
const MAX = 3;
const muscleLabel = muscleName;

/** Working sets per week for up to three muscles (pick which). Secondary muscles count half a set. */
export function WeeklyMuscleChart({ weeks, muscles }: { weeks: WeekMuscleSets[]; muscles: Muscle[] }) {
  const [chosen, setChosen] = useState<Muscle[]>(() => muscles.slice(0, MAX));
  const toggle = (m: Muscle) =>
    setChosen((c) => (c.includes(m) ? c.filter((x) => x !== m) : c.length >= MAX ? c : [...c, m]));
  if (muscles.length === 0)
    return (
      <EmptyState icon={ChartLine} compact>
        Finish a workout to see sets per muscle.
      </EmptyState>
    );
  const data = weeks.map((w) => ({ week: w.week, ...Object.fromEntries(chosen.map((m) => [m, w.sets[m] ?? 0])) }));
  const colorOf = (m: Muscle) => COLORS[chosen.indexOf(m)];

  return (
    <figure className="grid gap-3">
      <div role="group" aria-label={`Muscles to compare (up to ${MAX})`} className={chipRowWrap}>
        {muscles.map((m) => {
          const on = chosen.includes(m);
          return (
            <Chip key={m} selected={on} disabled={!on && chosen.length >= MAX} onClick={() => toggle(m)}>
              {on && <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ background: colorOf(m) }} />}
              {muscleLabel(m)}
            </Chip>
          );
        })}
      </div>
      {chosen.length > 1 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-[18px] text-muted-foreground" aria-label="Legend">
          {chosen.map((m, i) => (
            <li key={m} className="flex items-center gap-1.5">
              <span aria-hidden className="inline-block w-4" style={{ borderTop: `2px ${i === 0 ? "solid" : i === 1 ? "dashed" : "dotted"} ${colorOf(m)}` }} />
              {muscleLabel(m)}
            </li>
          ))}
        </ul>
      )}
      <div className="h-56 w-full" role="img" aria-label={`Working sets per week for ${chosen.map(muscleLabel).join(", ") || "no muscles"} over ${weeks.length} weeks.`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: -16 }}>
            <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
            <XAxis dataKey="week" tickFormatter={shortDate} tick={{ fill: "var(--viz-axis)", fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={24} />
            <YAxis allowDecimals={false} tick={{ fill: "var(--viz-axis)", fontSize: 12 }} axisLine={false} tickLine={false} width={40} />
            <Tooltip
              cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                const p = payload?.[0]?.payload as Record<string, number | string> | undefined;
                if (!active || !p) return null;
                return (
                  <TooltipBox
                    title={`Week of ${shortDate(String(p.week))}`}
                    rows={chosen.map((m, i) => ({ label: muscleLabel(m), value: `${p[m] ?? 0} sets`, color: colorOf(m), dashed: i > 0 }))}
                  />
                );
              }}
            />
            {chosen.map((m, i) => (
              <Line
                key={m}
                dataKey={m}
                stroke={colorOf(m)}
                strokeWidth={2}
                strokeDasharray={DASH[i]}
                dot={{ r: 4, fill: colorOf(m), stroke: "var(--card)", strokeWidth: 2 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="text-sm">
        <summary className="flex min-h-11 w-fit cursor-pointer items-center text-[13px] font-medium text-muted-foreground hover:text-foreground">Show as table</summary>
        <table className="mt-1 w-full text-left tabular-nums">
          <thead className="type-overline text-muted-foreground">
            <tr>
              <th className="py-1.5 pr-2 font-semibold">Week of</th>
              {chosen.map((m) => (
                <th key={m} className="py-1.5 pr-2 font-semibold">
                  {muscleLabel(m)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...weeks].reverse().map((w) => (
              <tr key={w.week} className="border-t border-border/70">
                <td className="py-1.5 pr-2">{shortDate(w.week)}</td>
                {chosen.map((m) => (
                  <td key={m} className="py-1.5 pr-2">
                    {w.sets[m] ?? 0}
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
