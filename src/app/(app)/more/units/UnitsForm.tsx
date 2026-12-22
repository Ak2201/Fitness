"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { segmentedItem, segmentedList } from "@/components/ui/segmented";
import { StatusMessage } from "@/components/ui/status";
import type { LengthUnit } from "@/lib/progress/measurements";
import type { DistanceUnit, Units, WeightUnit } from "@/lib/units";
import { caption, cardSection } from "../styles";
import { saveUnits } from "./actions";

function Choice<T extends string>({ legend, hint, value, options, onChange }: { legend: string; hint: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="grid min-w-0 gap-2">
      <legend className="mb-1 text-sm font-medium">{legend}</legend>
      <p className={caption}>{hint}</p>
      <div className={segmentedList} role="radiogroup" aria-label={legend}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={segmentedItem(value === o.value)}
          >
            <span className="truncate">{o.label}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function UnitsForm({ initial, initialLength = "cm" }: { initial: Units; initialLength?: LengthUnit }) {
  const [weight, setWeight] = useState<WeightUnit>(initial.weight);
  const [distance, setDistance] = useState<DistanceUnit>(initial.distance);
  const [length, setLength] = useState<LengthUnit>(initialLength);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  const save = () =>
    start(async () => {
      setMessage(null);
      const r = await saveUnits({ weightUnit: weight, distanceUnit: distance, lengthUnit: length });
      setMessage(r.ok ? { ok: true, text: "Saved. Workout screens now use these units." } : { ok: false, text: r.error });
    });

  return (
    <div className={cardSection}>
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
      <Choice
        legend="Body measurements"
        hint="For the tape on Progress → Body (waist, arms and so on). Saved measurements stay the same."
        value={length}
        onChange={setLength}
        options={[
          { value: "cm", label: "Centimetres (cm)" },
          { value: "in", label: "Inches (in)" },
        ]}
      />
      {message && (
        <StatusMessage tone={message.ok ? "success" : "error"} role={message.ok ? "status" : "alert"} className="rounded-2xl">
          {message.text}
        </StatusMessage>
      )}
      <Button size="lg" className="w-full" onClick={save} disabled={pending}>
        {pending ? "Saving…" : "Save units"}
      </Button>
    </div>
  );
}
