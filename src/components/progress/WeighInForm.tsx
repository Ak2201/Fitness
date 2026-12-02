"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteWeighIn, saveWeighIn } from "@/app/(app)/progress/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBodyWeight, type WeightUnit } from "@/lib/units";
import { shortDate } from "./ChartTooltip";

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
    <form onSubmit={submit} className="grid gap-3" noValidate>
      <div className="grid grid-cols-[1.3fr_1fr_1fr] gap-2">
        <div className="grid gap-1">
          <Label htmlFor="wi-date" className="text-xs text-muted-foreground">Date</Label>
          <Input id="wi-date" type="date" max={today} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} aria-invalid={Boolean(errors.date)} className="h-11 text-base" />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="wi-weight" className="text-xs text-muted-foreground">Weight ({unit})</Label>
          <Input id="wi-weight" type="number" inputMode="decimal" step="any" value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} aria-invalid={Boolean(errors.weightKg)} className="h-11 text-base" />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="wi-bf" className="text-xs text-muted-foreground">Body fat %</Label>
          <Input id="wi-bf" type="number" inputMode="decimal" step="any" placeholder="optional" value={f.bodyFat} onChange={(e) => setF({ ...f, bodyFat: e.target.value })} aria-invalid={Boolean(errors.bodyFatPct)} className="h-11 text-base" />
        </div>
      </div>
      {(errors.date || errors.weightKg || errors.bodyFatPct) && (
        <p role="alert" className="text-sm text-destructive">
          {errors.weightKg ?? errors.date ?? errors.bodyFatPct}
        </p>
      )}
      {saved && <p className="text-sm text-emerald-700 dark:text-emerald-400" aria-live="polite">Saved.</p>}
      <Button type="submit" className="h-11" disabled={pending}>
        {pending ? "Saving…" : "Save weigh-in"}
      </Button>
      <p className="text-xs text-muted-foreground">One weigh-in per day; saving the same date again replaces it. Weigh at the same time each day for the cleanest trend.</p>
    </form>
  );
}

export function WeighInList({ entries, unit = "kg" }: { entries: { id: string; date: string; weightKg: number; bodyFatPct: number | null }[]; unit?: WeightUnit }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (entries.length === 0) return null;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">Recent weigh-ins ({entries.length})</summary>
      <ul className="mt-2 divide-y rounded-xl border bg-card">
        {entries.map((e) => (
          <li key={e.id} className="flex items-center gap-3 px-4 py-2 tabular-nums">
            <span className="w-20 text-muted-foreground">{shortDate(e.date)}</span>
            <span className="flex-1 font-medium">
              {formatBodyWeight(e.weightKg, unit)}{e.bodyFatPct !== null && <span className="font-normal text-muted-foreground"> · {e.bodyFatPct}%</span>}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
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
