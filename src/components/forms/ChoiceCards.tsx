"use client";

import { Check } from "lucide-react";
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
        {options.map((o) => {
          const checked = value === o.value;
          return (
            <label
              key={String(o.value)}
              className={cn(
                "relative flex min-w-0 cursor-pointer rounded-xl border bg-card text-left transition-[color,background-color,border-color,transform] duration-(--dur-fast) active:scale-[0.98]",
                "border-border-strong/40 hover:bg-surface-2 has-checked:border-brand has-checked:bg-brand-soft has-checked:hover:bg-brand-soft",
                "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                compact ? "min-h-11 flex-col items-center justify-center px-1 py-2.5" : "min-h-14 items-center gap-3 px-4 py-3",
                error && "border-destructive/60",
              )}
            >
              <input
                type="radio"
                className="sr-only"
                name={name}
                value={String(o.value)}
                checked={checked}
                onChange={() => onChange(o.value)}
                onBlur={onBlur}
              />
              {compact ? (
                <span className={cn("text-base tabular-nums", checked ? "font-semibold" : "font-medium")}>{o.label}</span>
              ) : (
                <>
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="text-[15px] leading-5 font-medium">{o.label}</span>
                    {o.hint && <span className="text-[13px] leading-[18px] text-muted-foreground">{o.hint}</span>}
                  </span>
                  {/* The check (with the tint and border) marks the selected card, so it is never colour alone. */}
                  <Check className={cn("size-[18px] shrink-0 text-brand-text", !checked && "invisible")} aria-hidden />
                </>
              )}
            </label>
          );
        })}
      </div>
      <FieldError id={errorId} message={error} />
    </fieldset>
  );
}
