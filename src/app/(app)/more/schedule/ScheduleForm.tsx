"use client";

import { CircleAlert, CircleCheck } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { CheckboxChips } from "@/components/forms/CheckboxChips";
import { DayPicker } from "@/components/forms/DayPicker";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { CARDIO_LABELS } from "@/lib/labels";
import type { CardioType } from "@/lib/training";
import { CARDIO_TYPES } from "@/lib/validation/onboarding";
import { saveSchedule } from "./actions";

export interface ScheduleFormProps {
  initial: { gymDays: number[]; cardioTypes: CardioType[]; cardioDays: Partial<Record<CardioType, number[]>> };
}

export function ScheduleForm({ initial }: ScheduleFormProps) {
  const [gymDays, setGymDays] = useState(initial.gymDays);
  const [cardioTypes, setCardioTypes] = useState(initial.cardioTypes);
  const [cardioDays, setCardioDays] = useState(initial.cardioDays);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ planId: string | null; changed: boolean } | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDone(null);
    if (gymDays.length === 0) return setError("Pick at least one gym day");
    start(async () => {
      const r = await saveSchedule({ gymDays, cardioTypes, cardioDays: Object.fromEntries(cardioTypes.map((t) => [t, cardioDays[t] ?? []])) });
      if (r.ok) setDone({ planId: r.planId, changed: r.changed });
      else setError(r.error);
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-6" noValidate>
      <DayPicker
        id="gymDays"
        legend="Gym days"
        hint={`${gymDays.length} ${gymDays.length === 1 ? "day" : "days"} a week. Miss one and your sessions move to the next day you picked.`}
        value={gymDays}
        onChange={setGymDays}
      />
      <CheckboxChips
        legend="Cardio you do"
        options={CARDIO_TYPES.map((c) => ({ value: c, label: CARDIO_LABELS[c] }))}
        value={cardioTypes}
        onChange={setCardioTypes}
      />
      {cardioTypes.length > 0 && (
        <div className="grid gap-3 rounded-xl border p-3">
          <p className="text-sm text-muted-foreground">Pick the days for each one, or leave a row empty and we&apos;ll choose.</p>
          {cardioTypes.map((c) => (
            <DayPicker
              key={c}
              size="sm"
              legend={`${CARDIO_LABELS[c]} days`}
              value={cardioDays[c] ?? []}
              onChange={(days) => setCardioDays((prev) => ({ ...prev, [c]: days }))}
            />
          ))}
        </div>
      )}

      {error && (
        <Alert variant="destructive" role="alert">
          <CircleAlert aria-hidden />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {done && (
        <Alert role="status">
          <CircleCheck aria-hidden />
          <AlertDescription>
            {done.changed ? "Saved. Your week has been rebuilt on these days." : "Saved. Nothing in your week needed to change."}{" "}
            <Link href="/workout" className="font-medium underline underline-offset-4">
              See your week
            </Link>
          </AlertDescription>
        </Alert>
      )}
      <Button type="submit" className="h-12" disabled={pending}>
        {pending ? "Saving…" : "Save my days"}
      </Button>
    </form>
  );
}
