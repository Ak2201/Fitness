"use client";

import { DAY_NAMES, DAY_SHORT } from "@/lib/training/schedule";
import { cn } from "@/lib/utils";
import { FieldError } from "./FieldError";

interface Props {
  legend: string;
  hint?: string;
  /** ISO weekdays (1 = Mon … 7 = Sun). */
  value: number[];
  onChange: (days: number[]) => void;
  error?: string;
  id?: string;
  size?: "md" | "sm";
}

/** Seven toggleable weekday chips (Mon–Sun), backed by native checkboxes. Always returns days sorted. */
export function DayPicker({ legend, hint, value, onChange, error, id, size = "md" }: Props) {
  const toggle = (d: number) =>
    onChange((value.includes(d) ? value.filter((x) => x !== d) : [...value, d]).sort((a, b) => a - b));
  const errorId = id ? `${id}-error` : undefined;
  return (
    <fieldset className="grid gap-2" aria-describedby={error ? errorId : undefined}>
      <legend className={cn("font-medium", size === "md" ? "text-sm" : "text-xs text-muted-foreground")}>{legend}</legend>
      {hint && <p className="-mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-1 grid grid-cols-7 gap-1.5">
        {DAY_SHORT.map((short, i) => {
          const d = i + 1;
          const checked = value.includes(d);
          return (
            <label
              key={d}
              className={cn(
                "flex cursor-pointer items-center justify-center rounded-lg border font-medium transition-all duration-150 active:scale-95",
                "hover:bg-muted/60 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                size === "md" ? "h-11 text-sm" : "h-9 text-xs",
                checked && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
              )}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={checked}
                onChange={() => toggle(d)}
                aria-label={DAY_NAMES[i]}
              />
              <span aria-hidden>{short.slice(0, size === "md" ? 3 : 2)}</span>
            </label>
          );
        })}
      </div>
      {errorId && <FieldError id={errorId} message={error} />}
    </fieldset>
  );
}
