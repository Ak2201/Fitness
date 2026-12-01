"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { DistanceUnit, Units, WeightUnit } from "@/lib/units";
import { cn } from "@/lib/utils";
import { saveUnits } from "./actions";

function Choice<T extends string>({ legend, hint, value, options, onChange }: { legend: string; hint: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">{legend}</legend>
      <p className="-mt-1 text-sm text-muted-foreground">{hint}</p>
      <div className="flex gap-1 rounded-xl bg-muted p-1" role="radiogroup" aria-label={legend}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn("h-11 flex-1 rounded-lg text-sm font-medium transition-colors", value === o.value ? "bg-background shadow-sm" : "text-muted-foreground")}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function UnitsForm({ initial }: { initial: Units }) {
  const [weight, setWeight] = useState<WeightUnit>(initial.weight);
  const [distance, setDistance] = useState<DistanceUnit>(initial.distance);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      setMessage(null);
      const r = await saveUnits({ weightUnit: weight, distanceUnit: distance });
      setMessage(r.ok ? { ok: true, text: "Saved. Workout screens now use these units." } : { ok: false, text: r.error });
    });

  return (
    <div className="grid gap-5 rounded-xl border bg-card p-4">
      <Choice
        legend="Weight"
        hint="For lifts, plates and volume. Pounds use 5 lb steps when the weight goes up."
        value={weight}
        onChange={setWeight}
        options={[
          { value: "kg", label: "Kilograms (kg)" },
          { value: "lb", label: "Pounds (lb)" },
        ]}
      />
      <Choice
        legend="Distance"
        hint="For runs, rows and carries (short distances show in metres or yards)."
        value={distance}
        onChange={setDistance}
        options={[
          { value: "km", label: "Kilometres (km)" },
          { value: "mi", label: "Miles (mi)" },
        ]}
      />
      {message && (
        <p role={message.ok ? "status" : "alert"} className={cn("text-sm", message.ok ? "text-emerald-700 dark:text-emerald-400" : "text-destructive")}>
          {message.text}
        </p>
      )}
      <Button className="h-11" onClick={save} disabled={pending}>
        {pending ? "Saving…" : "Save units"}
      </Button>
    </div>
  );
}
