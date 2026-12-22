"use client";

import { ArrowDownRight, ArrowUpRight, Check, CircleAlert, Minus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { shortDate, TooltipBox } from "@/components/progress/ChartTooltip";
import { chartBox, dataTable, DisclosureSummary } from "@/components/progress/Disclosure";
import { lastDot } from "@/components/progress/lastDot";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status";
import {
  displayLength,
  formatLength,
  lengthDelta,
  MEASUREMENT_SITES,
  measurementSummary,
  SITE_HINTS,
  SITE_LABELS,
  type LengthUnit,
  type MeasurementRow,
  type MeasurementSite,
} from "@/lib/progress/measurements";
import { cn } from "@/lib/utils";
import { deleteMeasurement, saveMeasurements } from "./actions";

const S1 = "var(--viz-series-1)";
const change = (n: number | null, label: string, unit: LengthUnit) => {
  if (n === null) return null;
  const Icon = n < 0 ? ArrowDownRight : n > 0 ? ArrowUpRight : Minus;
  return (
    <span className="flex items-center gap-0.5 text-[13px] leading-[18px] text-muted-foreground tabular-nums">
      <Icon className="size-3.5" aria-hidden />
      {n > 0 ? "+" : n < 0 ? "−" : ""}
      {Math.abs(n)} {unit} {label}
    </span>
  );
};

export function Measurements({ rows, today, unit = "cm" }: { rows: (MeasurementRow & { id: string })[]; today: string; unit?: LengthUnit }) {
  const router = useRouter();
  const summary = useMemo(() => measurementSummary(rows, today), [rows, today]);
  // Stored in cm; shown (and typed) in the user's unit. Changes are differences of the shown values.
  const since4Weeks = (s: (typeof summary)[number]) => (s.fourWeeksAgoCm === null ? null : lengthDelta(s.fourWeeksAgoCm, s.latest.cm, unit));
  const sinceStart = (s: (typeof summary)[number]) => (s.points.length > 1 ? lengthDelta(s.startCm, s.latest.cm, unit) : null);
  const [site, setSite] = useState<MeasurementSite>(summary[0]?.site ?? "waist");
  const [form, setForm] = useState<Record<string, string>>({ date: today });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [adding, setAdding] = useState(rows.length === 0);
  const [pending, start] = useTransition();
  const chart = summary.find((s) => s.site === site);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      setErrors({});
      const input: Record<string, unknown> = { date: form.date, unit };
      for (const s of MEASUREMENT_SITES) if (form[s]?.trim()) input[s] = Number(form[s].replace(",", "."));
      const r = await saveMeasurements(input);
      if (!r.ok) {
        setErrors(r.fieldErrors ?? {});
        setMessage({ ok: false, text: r.error });
        return;
      }
      setMessage({ ok: true, text: "Measurements saved." });
      setForm({ date: today });
      setAdding(false);
      router.refresh();
    });
  };

  return (
    <section className="grid gap-4 rounded-2xl border border-border/70 bg-card p-4 shadow-card" aria-labelledby="tape-h">
      <SectionHeader
        id="tape-h"
        title="Measurements"
        action={
          !adding && (
            <Button size="sm" variant="tonal" className="relative after:absolute after:-inset-1" onClick={() => setAdding(true)}>
              Add
            </Button>
          )
        }
      />

      {summary.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {summary.map((s) => (
            <li key={s.site}>
              <button
                type="button"
                onClick={() => setSite(s.site)}
                aria-pressed={site === s.site}
                className={cn(
                  "relative grid w-full min-w-0 gap-1 rounded-xl border p-3 text-left transition-[background-color,border-color,transform] duration-(--dur-fast) active:scale-[0.98]",
                  site === s.site ? "border-brand bg-brand-soft" : "border-border-strong/40 bg-card hover:bg-surface-2",
                )}
              >
                <span className="text-[13px] leading-[18px] text-muted-foreground">{SITE_LABELS[s.site]}</span>
                <span className="type-stat">{formatLength(s.latest.cm, unit)}</span>
                {change(since4Weeks(s), unit === "in" ? "over 4 weeks" : "in 4 weeks", unit) ?? change(sinceStart(s), "since start", unit) ?? <span className="text-[13px] leading-[18px] text-muted-foreground">first entry</span>}
                {site === s.site && <Check className="absolute top-3 right-3 size-4 text-brand-text" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}

      {chart && chart.points.length > 1 && (
        <figure className="grid gap-2">
          <div className={chartBox} role="img" aria-label={`${SITE_LABELS[chart.site]} over time: latest ${formatLength(chart.latest.cm, unit)}.`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart.points.map((p) => ({ date: p.date, value: displayLength(p.cm, unit) }))} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
                <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fill: "var(--viz-axis)", fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={24} />
                <YAxis domain={["dataMin - 2", "dataMax + 2"]} tick={{ fill: "var(--viz-axis)", fontSize: 11 }} axisLine={false} tickLine={false} width={44} allowDecimals={false} />
                <Tooltip
                  cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    const p = payload?.[0]?.payload as { date: string; value: number } | undefined;
                    return active && p ? <TooltipBox title={shortDate(p.date)} rows={[{ label: SITE_LABELS[chart.site], value: `${p.value} ${unit}`, color: S1 }]} /> : null;
                  }}
                />
                <Line dataKey="value" stroke={S1} strokeWidth={2} dot={lastDot(chart.points.length, S1)} activeDot={{ r: 4 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <details className="group min-w-0">
            <DisclosureSummary>Show as table</DisclosureSummary>
            {/* Up to eleven columns: the table scrolls inside its own box, never the page. */}
            <div className="overflow-x-auto">
            <table className={cn(dataTable, "[&_td]:pr-2 [&_th]:pr-2")}>
              <thead>
                <tr>
                  <th>Date <span className="font-normal text-muted-foreground">({unit})</span></th>
                  {summary.map((s) => (
                    <th key={s.site}>
                      {SITE_LABELS[s.site]}
                    </th>
                  ))}
                  <th className="sr-only">Delete</th>
                </tr>
              </thead>
              <tbody>
                {[...rows]
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((r) => (
                    <tr key={r.id}>
                      <td className="whitespace-nowrap">{shortDate(r.date)}</td>
                      {summary.map((s) => (
                        <td key={s.site}>
                          {r[s.site] === null ? "–" : displayLength(r[s.site] as number, unit)}
                        </td>
                      ))}
                      <td className="text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Delete measurements from ${shortDate(r.date)}`}
                          className="text-muted-foreground"
                          onClick={() =>
                            start(async () => {
                              await deleteMeasurement({ id: r.id });
                              router.refresh();
                            })
                          }
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            </div>
          </details>
        </figure>
      )}

      {adding && (
        <form onSubmit={save} className="grid gap-4 rounded-xl bg-surface-2 p-3" noValidate>
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">
            Date
            <Input type="date" value={form.date} max={today} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} className="font-normal" />
          </label>
          <div className="grid grid-cols-2 gap-3">
            {MEASUREMENT_SITES.map((s) => (
              <label key={s} className="grid min-w-0 content-start gap-1.5 text-sm font-medium">
                <span>
                  {SITE_LABELS[s]} <span className="font-normal text-muted-foreground">{unit}</span>
                </span>
                <Input
                  inputMode="decimal"
                  value={form[s] ?? ""}
                  onChange={(e) => setForm((f) => ({ ...f, [s]: e.target.value }))}
                  aria-invalid={Boolean(errors[s])}
                  aria-describedby={`hint-${s}`}
                  className="w-full min-w-0 font-normal tabular-nums"
                />
                <span id={`hint-${s}`} className={cn("text-[13px] leading-[18px] font-normal", errors[s] ? "font-medium text-danger-text" : "text-muted-foreground")}>
                  {errors[s] ?? SITE_HINTS[s]}
                </span>
              </label>
            ))}
          </div>
          <p className="text-[13px] leading-[18px] text-muted-foreground">Fill in any you measured. Same time of day each time (morning is best).</p>
          <div className="flex gap-3">
            {rows.length > 0 && (
              <Button type="button" variant="outline" size="lg" onClick={() => setAdding(false)}>
                Cancel
              </Button>
            )}
            <Button type="submit" size="lg" className="min-w-0 flex-1" disabled={pending}>
              {pending ? "Saving…" : "Save measurements"}
            </Button>
          </div>
        </form>
      )}
      {message &&
        (message.ok ? (
          <StatusMessage tone="success" role="status">
            {message.text}
          </StatusMessage>
        ) : (
          <p role="alert" className="flex items-start gap-2.5 rounded-xl bg-danger-soft p-3.5 text-sm">
            <CircleAlert className="mt-px size-[18px] shrink-0 text-danger-text" aria-hidden />
            <span className="min-w-0">{message.text}</span>
          </p>
        ))}
    </section>
  );
}
