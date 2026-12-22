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
      {hint && <p className="-mt-1 text-[13px] leading-[18px] text-muted-foreground">{hint}</p>}
      <div className="mt-1 grid grid-cols-7 gap-1.5">
        {DAY_SHORT.map((short, i) => {
          const d = i + 1;
          const checked = value.includes(d);
          return (
            <label
              key={d}
              className={cn(
                "flex h-11 min-w-0 cursor-pointer items-center justify-center rounded-lg border font-medium transition-[color,background-color,border-color,transform] duration-(--dur-fast) active:scale-[0.96]",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                size === "md" ? "text-sm" : "text-xs",
                // Selected = ink chip (the checkbox's checked state carries it for screen readers).
                checked ? "border-transparent bg-foreground font-semibold text-background" : "border-border-strong/40 bg-card text-foreground hover:bg-surface-2",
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
