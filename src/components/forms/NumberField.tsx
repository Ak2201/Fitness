import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError } from "./FieldError";

type Props = Omit<ComponentProps<"input">, "type"> & {
  id: string;
  label: string;
  unit?: string;
  hint?: string;
  error?: string;
};

/** Numeric input (48 px) with the unit inside its right edge, mobile decimal keypad, and inline hint or error. */
export function NumberField({ id, label, unit, hint, error, className, ...input }: Props) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={className ?? "grid gap-1.5"}>
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          step="any"
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={unit ? "pr-14" : undefined}
          {...input}
        />
        {unit && (
          <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground">
            {unit}
          </span>
        )}
      </div>
      {error ? (
        <FieldError id={`${id}-error`} message={error} />
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-[13px] leading-[18px] text-muted-foreground">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
