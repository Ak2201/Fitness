"use client";

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DayBalance } from "@/lib/activity/balance";
import { shortDate, TooltipBox } from "./ChartTooltip";

const NEG = "var(--viz-negative)"; // deficit
const POS = "var(--viz-positive)"; // surplus
const fmt = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("en-US")}`;

/** Daily calorie balance (intake − burned): diverging bars around zero, with the plan's target line. */
export function BalanceChart({ days, planned }: { days: DayBalance[]; planned: number }) {
  const logged = days.filter((d) => d.balance !== null);
  const data = days.map((d) => ({ ...d, label: shortDate(d.date), value: d.balance }));
  // Symmetric axis rounded up to a multiple of 250, with five evenly spaced ticks.
  const extent = Math.ceil((Math.max(500, ...logged.map((d) => Math.abs(d.balance!)), Math.abs(planned)) * 1.1) / 250) * 250;
  const ticks = [-extent, -extent / 2, 0, extent / 2, extent];

  return (
    <figure className="grid gap-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: NEG }} /> Deficit
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: POS }} /> Surplus
        </li>
        <li className="flex items-center gap-1.5">
          <span aria-hidden className="inline-block w-4" style={{ borderTop: "2px dashed var(--viz-axis)" }} /> Plan ({fmt(planned)} kcal)
        </li>
      </ul>

      {logged.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Log food to see your daily balance.</p>
      ) : (
        <div className="h-56 w-full" role="img" aria-label={`Daily calorie balance for the last ${days.length} days; ${logged.length} days with food logged.`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -4 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
              <XAxis dataKey="label" tick={{ fill: "var(--viz-axis)", fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
              <YAxis domain={[-extent, extent]} ticks={ticks} tickFormatter={(v: number) => fmt(Math.round(v))} tick={{ fill: "var(--viz-axis)", fontSize: 11 }} axisLine={false} tickLine={false} width={52} allowDecimals={false} />
              <ReferenceLine y={0} stroke="var(--viz-axis)" />
              <ReferenceLine y={planned} stroke="var(--viz-axis)" strokeDasharray="4 4" />
              <Tooltip
                cursor={{ fill: "var(--muted)" }}
                content={({ active, payload }) => {
                  const d = payload?.[0]?.payload as DayBalance | undefined;
                  if (!active || !d) return null;
                  return (
                    <TooltipBox
                      title={shortDate(d.date)}
                      rows={[
                        { label: "Eaten", value: d.intake === null ? "not logged" : `${d.intake.toLocaleString("en-US")} kcal` },
                        { label: d.basis === "apple" ? "Burned (Apple data)" : "Burned (estimate)", value: `${d.burned.toLocaleString("en-US")} kcal` },
                        ...(d.balance !== null ? [{ label: "Balance", value: `${fmt(d.balance)} kcal`, color: d.balance < 0 ? NEG : POS }] : []),
                      ]}
                    />
                  );
                }}
              />
              <Bar dataKey="value" isAnimationActive={false}>
                {/* Round only the data end; the end on the zero line stays square. */}
                {data.map((d) => (
                  <Cell
                    key={d.date}
                    fill={(d.value ?? 0) < 0 ? NEG : POS}
                    radius={((d.value ?? 0) < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0]) as unknown as number}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Show as table</summary>
        <table className="mt-2 w-full text-left tabular-nums">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 font-medium">Date</th>
              <th className="py-1 font-medium">Eaten</th>
              <th className="py-1 font-medium">Burned</th>
              <th className="py-1 font-medium">Balance</th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((d) => (
              <tr key={d.date} className="border-t">
                <td className="py-1">{shortDate(d.date)}</td>
                <td className="py-1">{d.intake === null ? "–" : d.intake.toLocaleString("en-US")}</td>
                <td className="py-1">
                  {d.burned.toLocaleString("en-US")}
                  {d.basis === "estimate" && <span className="text-muted-foreground"> est.</span>}
                </td>
                <td className="py-1">{d.balance === null ? "–" : fmt(d.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
