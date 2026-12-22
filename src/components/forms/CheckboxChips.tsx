"use client";

import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props<T extends string> {
  legend: string;
  hint?: string;
  options: readonly { value: T; label: string }[];
  value: T[];
  onChange: (value: T[]) => void;
}

/** Multi-select rendered as toggle chips, backed by native checkboxes. */
export function CheckboxChips<T extends string>({ legend, hint, options, value, onChange }: Props<T>) {
  const toggle = (v: T) => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">{legend}</legend>
      {hint && <p className="-mt-1 text-[13px] leading-[18px] text-muted-foreground">{hint}</p>}
      <div className="mt-1 flex flex-wrap gap-2">
        {options.map((o) => {
          const checked = value.includes(o.value);
          return (
            <label
              key={o.value}
              className={cn(
                "inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors duration-(--dur-fast) active:scale-[0.98]",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                // A selected chip is ink (not orange), with a check so it is never colour alone.
                checked ? "border-transparent bg-foreground text-background" : "border-border-strong/40 bg-card text-foreground hover:bg-surface-2",
              )}
            >
              <input type="checkbox" className="sr-only" checked={checked} onChange={() => toggle(o.value)} />
              {checked && <Check className="size-4" aria-hidden />}
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
