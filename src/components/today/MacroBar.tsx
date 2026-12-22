import { ProgressBar, type ProgressTone } from "@/components/ui/progress";

/** One macro: label, a small bar in the macro's colour, then "eaten / target g". */
export function MacroBar({ label, value, target, tone }: { label: string; value: number; target: number; tone: Extract<ProgressTone, "protein" | "carbs" | "fat"> }) {
  const fraction = target > 0 ? value / target : 0;
  return (
    <div className="grid min-w-0 gap-1.5">
      <span className="truncate text-[13px] leading-[18px] font-medium">{label}</span>
      {/* The bar keeps its values in grams (the shared bar only speaks 0–100), so the drawn bar inside is decoration. */}
      <div role="progressbar" aria-label={`${label} progress`} aria-valuemin={0} aria-valuemax={target} aria-valuenow={value}>
        <ProgressBar value={fraction} tone={tone} size="sm" decorative />
      </div>
      <span className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
        {value} / {target} g
      </span>
    </div>
  );
}
