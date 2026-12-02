"use client";

import { CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addActivity } from "@/app/(app)/activity/actions";
import { ChoiceCards } from "@/components/forms/ChoiceCards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBodyWeight, type WeightUnit } from "@/lib/units";
import { ACTIVITY_LABELS, ACTIVITY_TYPES, estimateActivityKcal, INTENSITIES, INTENSITY_HINTS, metFor, type ActivityType, type Intensity } from "@/lib/activity/met";

interface Props {
  today: string;
  weightKg: number | null;
  /** Imported Apple workouts by date, to warn about logging the same session twice. */
  imported: { date: string; type: string }[];
  unit?: WeightUnit;
}

export function AddActivityForm({ today, weightKg, imported, unit = "kg" }: Props) {
  const router = useRouter();
  const [date, setDate] = useState(today);
  const [type, setType] = useState<ActivityType>("badminton");
  const [intensity, setIntensity] = useState<Intensity>("moderate");
  const [minutes, setMinutes] = useState("60");
  const [useOwn, setUseOwn] = useState(false);
  const [own, setOwn] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  const mins = Number(minutes);
  const estimate = weightKg && mins > 0 ? estimateActivityKcal(metFor(type, intensity), weightKg, mins) : null;
  const duplicate = imported.some((a) => a.date === date && a.type === type);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    start(async () => {
      const r = await addActivity({
        date,
        type,
        intensity,
        durationMin: minutes.trim() === "" ? undefined : mins,
        caloriesOverride: useOwn && own.trim() !== "" ? Number(own) : null,
      });
      if (r.ok) {
        setSaved(true);
        setErrors({});
        router.refresh();
      } else {
        setSaved(false);
        setErrors({ ...(r.fieldErrors ?? {}), form: r.error });
      }
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <div className="grid gap-1.5">
        <Label htmlFor="act-type">Activity</Label>
        <select
          id="act-type"
          value={type}
          onChange={(e) => setType(e.target.value as ActivityType)}
          className="h-11 rounded-lg border border-input bg-background px-3 text-base"
        >
          {ACTIVITY_TYPES.map((t) => (
            <option key={t} value={t}>
              {ACTIVITY_LABELS[t]}
            </option>
          ))}
        </select>
      </div>

      <ChoiceCards
        name="intensity"
        legend="How hard?"
        columns={3}
        options={INTENSITIES.map((i) => ({ value: i, label: i[0].toUpperCase() + i.slice(1), hint: INTENSITY_HINTS[type][i] }))}
        value={intensity}
        onChange={setIntensity}
      />

      <div className="grid grid-cols-2 gap-3">
        <div className="grid gap-1.5">
          <Label htmlFor="act-min">Minutes</Label>
          <Input id="act-min" type="number" inputMode="numeric" min="1" value={minutes} onChange={(e) => setMinutes(e.target.value)} aria-invalid={Boolean(errors.durationMin)} className="h-11 text-base" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="act-date">Date</Label>
          <Input id="act-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={Boolean(errors.date)} className="h-11 text-base" />
        </div>
      </div>

      <div className="rounded-xl bg-muted/60 p-4" aria-live="polite">
        {useOwn ? (
          <div className="grid gap-1.5">
            <Label htmlFor="act-kcal">Calories from your watch or machine</Label>
            <Input id="act-kcal" type="number" inputMode="numeric" min="0" value={own} onChange={(e) => setOwn(e.target.value)} className="h-11 bg-background text-base" />
          </div>
        ) : (
          <p>
            <span className="text-2xl font-semibold tabular-nums">{estimate === null ? "–" : `≈ ${estimate}`}</span>{" "}
            <span className="text-muted-foreground">kcal (estimate)</span>
          </p>
        )}
        <p className="mt-1 text-xs text-muted-foreground">
          {useOwn
            ? "We'll use your number instead of an estimate."
            : weightKg
              ? `From MET values (Compendium of Physical Activities) at ${formatBodyWeight(weightKg, unit)}, counting only calories above resting.`
              : "Log your weight on Progress to get an estimate."}
        </p>
        <button type="button" onClick={() => setUseOwn((v) => !v)} className="mt-2 text-sm font-medium text-primary underline underline-offset-4">
          {useOwn ? "Use the estimate instead" : "I have the calories from a device"}
        </button>
      </div>

      {duplicate && (
        <p className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
          You already have an imported {ACTIVITY_LABELS[type].toLowerCase()} workout on this day from Apple Health. Skip this if it&apos;s the same session, or it&apos;ll be counted twice.
        </p>
      )}

      {Object.entries(errors)
        .filter(([k]) => k !== "form")
        .slice(0, 1)
        .map(([k, m]) => (
          <p key={k} role="alert" className="text-sm text-destructive">
            {m}
          </p>
        ))}
      {errors.form && !Object.keys(errors).some((k) => k !== "form") && (
        <p role="alert" className="text-sm text-destructive">
          {errors.form}
        </p>
      )}
      {saved && <p className="text-sm text-emerald-700 dark:text-emerald-400">Saved.</p>}

      <Button type="submit" className="h-12" disabled={pending}>
        {pending ? "Saving…" : "Add activity"}
      </Button>
    </form>
  );
}
