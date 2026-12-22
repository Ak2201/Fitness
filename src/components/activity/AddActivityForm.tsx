"use client";

import { CircleAlert } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addActivity } from "@/app/(app)/activity/actions";
import { ChoiceCards } from "@/components/forms/ChoiceCards";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/select";
import { StatusMessage } from "@/components/ui/status";
import { formatBodyWeight, type WeightUnit } from "@/lib/units";
import { ACTIVITY_LABELS, ACTIVITY_TYPES, estimateActivityKcal, INTENSITIES, INTENSITY_HINTS, metFor, type ActivityType, type Intensity } from "@/lib/activity/met";

const errorText = "flex items-start gap-1 text-[13px] leading-[18px] font-medium text-danger-text";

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
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid gap-1.5">
        <Label htmlFor="act-type">Activity</Label>
        <NativeSelect id="act-type" value={type} onChange={(e) => setType(e.target.value as ActivityType)}>
          {ACTIVITY_TYPES.map((t) => (
            <option key={t} value={t}>
              {ACTIVITY_LABELS[t]}
            </option>
          ))}
        </NativeSelect>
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
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="act-min">Minutes</Label>
          <Input id="act-min" type="number" inputMode="numeric" min="1" value={minutes} onChange={(e) => setMinutes(e.target.value)} aria-invalid={Boolean(errors.durationMin)} className="tabular-nums" />
        </div>
        <div className="grid min-w-0 gap-1.5">
          <Label htmlFor="act-date">Date</Label>
          <Input id="act-date" type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={Boolean(errors.date)} />
        </div>
      </div>

      <div className="rounded-xl bg-surface-2 p-4" aria-live="polite">
        {useOwn ? (
          <div className="grid gap-1.5">
            <Label htmlFor="act-kcal">Calories from your watch or machine</Label>
            <Input id="act-kcal" type="number" inputMode="numeric" min="0" value={own} onChange={(e) => setOwn(e.target.value)} className="tabular-nums" />
          </div>
        ) : (
          <p>
            <span className="type-stat">{estimate === null ? "–" : `≈ ${estimate}`}</span>{" "}
            <span className="type-unit">kcal (estimate)</span>
          </p>
        )}
        <p className="mt-1.5 text-[13px] leading-[18px] text-muted-foreground">
          {useOwn
            ? "We'll use your number instead of an estimate."
            : weightKg
              ? `From MET values (Compendium of Physical Activities) at ${formatBodyWeight(weightKg, unit)}, counting only calories above resting.`
              : "Log your weight on Progress to get an estimate."}
        </p>
        <button type="button" onClick={() => setUseOwn((v) => !v)} className="mt-1 inline-flex min-h-11 items-center text-left text-sm font-medium text-brand-text underline underline-offset-4">
          {useOwn ? "Use the estimate instead" : "I have the calories from a device"}
        </button>
      </div>

      {duplicate && (
        <p className="flex items-start gap-2.5 rounded-xl bg-warning-soft p-3.5 text-sm">
          <CircleAlert className="mt-px size-[18px] shrink-0 text-warning-text" aria-hidden />
          <span className="min-w-0">
            You already have an imported {ACTIVITY_LABELS[type].toLowerCase()} workout on this day from Apple Health. Skip this if it&apos;s the same session, or it&apos;ll be counted twice.
          </span>
        </p>
      )}

      {Object.entries(errors)
        .filter(([k]) => k !== "form")
        .slice(0, 1)
        .map(([k, m]) => (
          <p key={k} role="alert" className={errorText}>
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {m}
          </p>
        ))}
      {errors.form && !Object.keys(errors).some((k) => k !== "form") && (
        <p role="alert" className={errorText}>
          <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {errors.form}
        </p>
      )}
      {saved && <StatusMessage tone="success">Saved.</StatusMessage>}

      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Saving…" : "Add activity"}
      </Button>
    </form>
  );
}
