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
      {hint && <p className="-mt-1 text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-1 flex flex-wrap gap-2">
        {options.map((o) => {
          const checked = value.includes(o.value);
          return (
            <label
              key={o.value}
              className={cn(
                "inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors",
                "hover:bg-muted/60 has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
                checked && "border-primary bg-primary text-primary-foreground hover:bg-primary/90",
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
