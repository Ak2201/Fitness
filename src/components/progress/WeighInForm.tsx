"use client";

import { CircleAlert, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteWeighIn, saveWeighIn } from "@/app/(app)/progress/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { StatusMessage } from "@/components/ui/status";
import { formatBodyWeight, type WeightUnit } from "@/lib/units";
import { shortDate } from "./ChartTooltip";
import { DisclosureSummary } from "./Disclosure";

export function WeighInForm({ today, unit = "kg" }: { today: string; unit?: WeightUnit }) {
  const router = useRouter();
  const [f, setF] = useState({ date: today, weight: "", bodyFat: "" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await saveWeighIn({
        date: f.date,
        // Sent as typed; the server converts lb to kg.
        weight: f.weight.trim() === "" ? undefined : Number(f.weight),
        unit,
        bodyFatPct: f.bodyFat.trim() === "" ? null : Number(f.bodyFat),
      });
      if (r.ok) {
        setErrors({});
        setSaved(true);
        setF({ ...f, weight: "", bodyFat: "" });
        router.refresh();
      } else {
        setSaved(false);
        setErrors({ ...(r.fieldErrors ?? {}), form: r.error });
      }
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl bg-surface-2 p-3" noValidate>
      {/* Date on its own row on a phone (a date field needs the width), three columns once there is room. */}
      <div className="grid grid-cols-2 gap-3 min-[480px]:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="col-span-2 grid min-w-0 gap-1.5 min-[480px]:col-span-1">
          <Label htmlFor="wi-date">Date</Label>
          <Input id="wi-date" type="date" max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} aria-invalid={Boolean(errors.date)} />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="wi-weight">Weight ({unit})</Label>
          <Input id="wi-weight" type="number" inputMode="decimal" step="any" value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} aria-invalid={Boolean(errors.weightKg)} className="tabular-nums" />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="wi-bf">Body fat %</Label>
          <Input id="wi-bf" type="number" inputMode="decimal" step="any" placeholder="optional" value={f.bodyFat} onChange={(e) => setF({ ...f, bodyFat: e.target.value })} aria-invalid={Boolean(errors.bodyFatPct)} className="tabular-nums" />
        </div>
      </div>
      {(errors.date || errors.weightKg || errors.bodyFatPct) && (
        <p role="alert" className="flex items-start gap-1 text-[13px] leading-[18px] font-medium text-danger-text">
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {errors.weightKg ?? errors.date ?? errors.bodyFatPct}
        </p>
      )}
      {saved && (
        <StatusMessage tone="success" aria-live="polite">
          Saved.
        </StatusMessage>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Saving…" : "Save weigh-in"}
      </Button>
      <p className="text-[13px] leading-[18px] text-muted-foreground">One weigh-in per day; saving the same date again replaces it. Weigh at the same time each day for the cleanest trend.</p>
    </form>
  );
}

export function WeighInList({ entries, unit = "kg" }: { entries: { id: string; date: string; weightKg: number; bodyFatPct: number | null }[]; unit?: WeightUnit }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (entries.length === 0) return null;
  return (
    <details className="group text-sm">
      <DisclosureSummary>Recent weigh-ins ({entries.length})</DisclosureSummary>
      <ul className="mt-1 divide-y divide-border/70 border-t border-border/70">
        {entries.map((e) => (
          <li key={e.id} className="flex min-h-12 items-center gap-3 py-1 tabular-nums">
            <span className="w-20 shrink-0 text-muted-foreground">{shortDate(e.date)}</span>
            <span className="min-w-0 flex-1 font-medium">
              {formatBodyWeight(e.weightKg, unit)}{e.bodyFatPct !== null && <span className="font-normal text-muted-foreground"> · {e.bodyFatPct}%</span>}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground"
              disabled={pending}
              aria-label={`Delete weigh-in on ${shortDate(e.date)}`}
              onClick={() =>
                start(async () => {
                  const r = await deleteWeighIn({ id: e.id });
                  if (r.ok) router.refresh();
                })
              }
            >
              <Trash2 aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
    </details>
  );
}
