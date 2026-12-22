"use client";

import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DayBalance } from "@/lib/activity/balance";
import { Utensils } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { shortDate, TooltipBox } from "./ChartTooltip";
import { chartBox, dataTable, DisclosureSummary, legendItem, legendList } from "./Disclosure";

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
      <ul className={legendList} aria-label="Legend">
        <li className={legendItem}>
          <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: NEG }} /> Deficit
        </li>
        <li className={legendItem}>
          <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: POS }} /> Surplus
        </li>
        <li className={legendItem}>
          <span aria-hidden className="inline-block w-4" style={{ borderTop: "2px dashed var(--viz-axis)" }} /> Plan ({fmt(planned)} kcal)
        </li>
      </ul>

      {logged.length === 0 ? (
        <EmptyState icon={Utensils} compact>
          Log food to see your daily balance.
        </EmptyState>
      ) : (
        <div className={chartBox} role="img" aria-label={`Daily calorie balance for the last ${days.length} days; ${logged.length} days with food logged.`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -4 }} barCategoryGap={2}>
              <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
              <XAxis dataKey="label" tick={{ fill: "var(--viz-axis)", fontSize: 11 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
              <YAxis domain={[-extent, extent]} ticks={ticks} tickFormatter={(v: number) => fmt(Math.round(v))} tick={{ fill: "var(--viz-axis)", fontSize: 11 }} axisLine={false} tickLine={false} width={52} allowDecimals={false} />
              <ReferenceLine y={0} stroke="var(--viz-axis)" />
              <ReferenceLine y={planned} stroke="var(--viz-axis)" strokeDasharray="4 4" />
              <Tooltip
                cursor={{ fill: "var(--surface-2)" }}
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
              <Bar dataKey="value" maxBarSize={28} isAnimationActive={false}>
                {/* Round only the data end; the end on the zero line stays square. */}
                {data.map((d) => (
                  <Cell
                    key={d.date}
                    fill={(d.value ?? 0) < 0 ? NEG : POS}
                    radius={((d.value ?? 0) < 0 ? [0, 0, 6, 6] : [6, 6, 0, 0]) as unknown as number}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <details className="group">
        <DisclosureSummary>Show as table</DisclosureSummary>
        <table className={dataTable}>
          <thead>
            <tr>
              <th>Date</th>
              <th>Eaten</th>
              <th>Burned</th>
              <th>Balance</th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((d) => (
              <tr key={d.date}>
                <td>{shortDate(d.date)}</td>
                <td>{d.intake === null ? "–" : d.intake.toLocaleString("en-US")}</td>
                <td>
                  {d.burned.toLocaleString("en-US")}
                  {d.basis === "estimate" && <span className="text-muted-foreground"> est.</span>}
                </td>
                <td>{d.balance === null ? "–" : fmt(d.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
