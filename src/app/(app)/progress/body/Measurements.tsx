"use client";

import { ArrowDownRight, ArrowUpRight, Minus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { shortDate, TooltipBox } from "@/components/progress/ChartTooltip";
import { Button } from "@/components/ui/button";
import { MEASUREMENT_SITES, measurementSummary, SITE_HINTS, SITE_LABELS, type MeasurementRow, type MeasurementSite } from "@/lib/progress/measurements";
import { cn } from "@/lib/utils";
import { deleteMeasurement, saveMeasurements } from "./actions";

const S1 = "var(--viz-series-1)";
const change = (n: number | null, label: string) => {
  if (n === null) return null;
  const Icon = n < 0 ? ArrowDownRight : n > 0 ? ArrowUpRight : Minus;
  return (
    <span className="flex items-center gap-0.5 text-xs text-muted-foreground tabular-nums">
      <Icon className="size-3.5" aria-hidden />
      {n > 0 ? "+" : n < 0 ? "−" : ""}
      {Math.abs(n)} cm {label}
    </span>
  );
};

export function Measurements({ rows, today }: { rows: (MeasurementRow & { id: string })[]; today: string }) {
  const router = useRouter();
  const summary = useMemo(() => measurementSummary(rows, today), [rows, today]);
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
      const input: Record<string, unknown> = { date: form.date };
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
    <section className="grid gap-4 rounded-xl border bg-card p-4" aria-labelledby="tape-h">
      <div className="flex items-center justify-between gap-2">
        <h2 id="tape-h" className="text-lg font-semibold">
          Measurements
        </h2>
        {!adding && (
          <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
            Add
          </Button>
        )}
      </div>

      {summary.length > 0 && (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {summary.map((s) => (
            <li key={s.site}>
              <button
                type="button"
                onClick={() => setSite(s.site)}
                aria-pressed={site === s.site}
                className={cn("grid w-full gap-0.5 rounded-lg border p-3 text-left", site === s.site && "border-primary bg-primary/5")}
              >
                <span className="text-xs text-muted-foreground">{SITE_LABELS[s.site]}</span>
                <span className="text-lg font-semibold tabular-nums">{s.latest.cm} cm</span>
                {change(s.since4Weeks, "in 4 weeks") ?? change(s.sinceStart, "since start") ?? <span className="text-xs text-muted-foreground">first entry</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {chart && chart.points.length > 1 && (
        <figure className="grid gap-2">
          <div className="h-48 w-full" role="img" aria-label={`${SITE_LABELS[chart.site]} over time: latest ${chart.latest.cm} cm.`}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chart.points} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                <CartesianGrid vertical={false} stroke="var(--viz-grid)" />
                <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fill: "var(--viz-axis)", fontSize: 12 }} axisLine={false} tickLine={false} minTickGap={24} />
                <YAxis domain={["dataMin - 2", "dataMax + 2"]} tick={{ fill: "var(--viz-axis)", fontSize: 12 }} axisLine={false} tickLine={false} width={44} allowDecimals={false} />
                <Tooltip
                  cursor={{ stroke: "var(--viz-axis)", strokeWidth: 1 }}
                  content={({ active, payload }) => {
                    const p = payload?.[0]?.payload as { date: string; cm: number } | undefined;
                    return active && p ? <TooltipBox title={shortDate(p.date)} rows={[{ label: SITE_LABELS[chart.site], value: `${p.cm} cm`, color: S1 }]} /> : null;
                  }}
                />
                <Line dataKey="cm" stroke={S1} strokeWidth={2} dot={{ r: 4, fill: S1, stroke: "var(--card)", strokeWidth: 2 }} activeDot={{ r: 6 }} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <details className="text-sm">
            <summary className="cursor-pointer text-muted-foreground">Show as table</summary>
            <table className="mt-2 w-full text-left tabular-nums">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="py-1 font-medium">Date</th>
                  {summary.map((s) => (
                    <th key={s.site} className="py-1 font-medium">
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
                    <tr key={r.id} className="border-t">
                      <td className="py-1">{shortDate(r.date)}</td>
                      {summary.map((s) => (
                        <td key={s.site} className="py-1">
                          {r[s.site] ?? "–"}
                        </td>
                      ))}
                      <td className="py-1 text-right">
                        <button
                          type="button"
                          aria-label={`Delete measurements from ${shortDate(r.date)}`}
                          className="text-muted-foreground"
                          onClick={() =>
                            start(async () => {
                              await deleteMeasurement({ id: r.id });
                              router.refresh();
                            })
                          }
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </details>
        </figure>
      )}

      {adding && (
        <form onSubmit={save} className="grid gap-3 rounded-lg bg-muted/40 p-3" noValidate>
          <label className="grid gap-1 text-sm font-medium">
            Date
            <input
              type="date"
              value={form.date}
              max={today}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              className="h-11 rounded-lg border border-input bg-background px-3 text-base font-normal"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            {MEASUREMENT_SITES.map((s) => (
              <label key={s} className="grid min-w-0 gap-1 text-sm font-medium">
                <span>
                  {SITE_LABELS[s]} <span className="font-normal text-muted-foreground">cm</span>
                </span>
                <input
                  inputMode="decimal"
                  value={form[s] ?? ""}
                  onChange={(e) => setForm((f) => ({ ...f, [s]: e.target.value }))}
                  aria-invalid={Boolean(errors[s])}
                  aria-describedby={`hint-${s}`}
                  className="h-11 w-full min-w-0 rounded-lg border border-input bg-background px-3 text-base font-normal tabular-nums aria-invalid:border-destructive"
                />
                <span id={`hint-${s}`} className="text-xs font-normal text-muted-foreground">
                  {errors[s] ?? SITE_HINTS[s]}
                </span>
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">Fill in any you measured. Same time of day each time (morning is best).</p>
          <div className="flex gap-2">
            <Button type="submit" className="h-11 flex-1" disabled={pending}>
              {pending ? "Saving…" : "Save measurements"}
            </Button>
            {rows.length > 0 && (
              <Button type="button" variant="ghost" className="h-11" onClick={() => setAdding(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      )}
      {message && (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-emerald-700 dark:text-emerald-400" : "text-sm text-destructive"}>
          {message.text}
        </p>
      )}
    </section>
  );
}
