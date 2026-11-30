"use client";

import { cn } from "@/lib/utils";
import { FieldError } from "./FieldError";

export interface Choice<T extends string | number> {
  value: T;
  label: string;
  hint?: string;
}

interface Props<T extends string | number> {
  name: string;
  legend: string;
  options: readonly Choice<T>[];
  value: T | undefined;
  onChange: (value: T) => void;
  onBlur?: () => void;
  error?: string;
  columns?: 1 | 2 | 3 | 4 | 7;
  compact?: boolean;
}

const COLS = {
  1: "grid-cols-1",
  2: "grid-cols-2",
  3: "grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4",
  7: "grid-cols-7",
} as const;

/** Single-choice group rendered as tappable cards, backed by native radio inputs. */
export function ChoiceCards<T extends string | number>({
  name,
  legend,
  options,
  value,
  onChange,
  onBlur,
  error,
  columns = 1,
  compact = false,
}: Props<T>) {
  const errorId = `${name}-error`;
  return (
    <fieldset className="grid gap-2" aria-describedby={error ? errorId : undefined}>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className={cn("grid gap-2", COLS[columns])}>
        {options.map((o) => (
          <label
            key={String(o.value)}
            className={cn(
              "flex cursor-pointer flex-col rounded-xl border bg-card text-left transition-colors",
              "hover:bg-muted/60 has-checked:border-primary has-checked:bg-primary/5 has-checked:ring-1 has-checked:ring-primary",
              "has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
              compact ? "items-center justify-center px-1 py-3" : "gap-0.5 px-4 py-3",
              error && "border-destructive/60",
            )}
          >
            <input
              type="radio"
              className="sr-only"
              name={name}
              value={String(o.value)}
              checked={value === o.value}
              onChange={() => onChange(o.value)}
              onBlur={onBlur}
            />
            <span className={cn("font-medium", compact && "text-base tabular-nums")}>{o.label}</span>
            {o.hint && <span className="text-sm text-muted-foreground">{o.hint}</span>}
          </label>
        ))}
      </div>
      <FieldError id={errorId} message={error} />
    </fieldset>
  );
}
