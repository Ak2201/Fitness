import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ProgressTone = "brand" | "success" | "warning" | "danger" | "water" | "protein" | "carbs" | "fat";

const TONE_VAR: Record<ProgressTone, string> = {
  brand: "var(--brand)",
  success: "var(--success)",
  warning: "var(--warning)",
  danger: "var(--destructive)",
  water: "var(--water)",
  protein: "var(--macro-protein)",
  carbs: "var(--macro-carbs)",
  fat: "var(--macro-fat)",
};

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/**
 * Progress ring (spec 4.6).
 * - `value`: 0–1 (clamped for drawing only; never changes the number you show).
 * - `size` / `stroke` in px. Hero 184/14, medium 96/10, small 56/6, mini 28/4.
 * - `tone`: brand (default) | success | warning | danger | water | protein | carbs | fat.
 * - `over`: draws the progress in the warning colour; the centre text must also say so in words.
 * - `label`: accessible name; the wrapper is then `role="img"` (override with `role`). Without a label the ring is
 *   plain decoration and the centre content speaks for itself.
 * - `children`: centre content (e.g. `HeroNumber`).
 * - `track`: track colour; default `var(--surface-2)` (use `var(--surface-3)` on an inset surface).
 * Fills once on first paint; later changes ease over `--dur-base`.
 */
export function ProgressRing({
  value,
  size = 96,
  stroke = 10,
  tone = "brand",
  over = false,
  label,
  role,
  children,
  track = "var(--surface-2)",
  className,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tone?: ProgressTone;
  over?: boolean;
  label?: string;
  role?: string;
  children?: ReactNode;
  track?: string;
  className?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c * (1 - clamp01(value));
  return (
    <div
      role={label ? (role ?? "img") : role}
      aria-label={label}
      className={cn("relative grid shrink-0 place-items-center", className)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          data-slot="ring-progress"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={over ? "var(--warning)" : TONE_VAR[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          className="animate-ring transition-[stroke-dashoffset] duration-(--dur-base)"
          style={{ "--ring-circumference": c } as CSSProperties}
        />
      </svg>
      {children != null && <div className="relative grid min-w-0 justify-items-center text-center">{children}</div>}
    </div>
  );
}

/**
 * Progress bar (spec 4.6).
 * - `value`: 0–1 (clamped for drawing).
 * - `tone`: as for the ring. `size`: `"md"` (8 px) or `"sm"` (6 px).
 * - `label`: accessible name; the bar is `role="progressbar"` with `aria-valuenow` 0–100.
 * - `decorative`: no role or ARIA values at all. Use it when the bar you are replacing had no `progressbar` role, so
 *   the accessibility tree stays as it was.
 * - `fillClassName`: replaces the tone colour (e.g. `bg-(--viz-series-1)` for chart-coloured bars).
 */
export function ProgressBar({
  value,
  tone = "brand",
  size = "md",
  label,
  decorative = false,
  className,
  fillClassName,
}: {
  value: number;
  tone?: ProgressTone;
  size?: "sm" | "md";
  label?: string;
  decorative?: boolean;
  className?: string;
  fillClassName?: string;
}) {
  const pct = Math.round(clamp01(value) * 100);
  const a11y = decorative ? { "aria-hidden": true } : { role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": pct, "aria-label": label };
  return (
    <div {...a11y} className={cn("overflow-hidden rounded-full bg-surface-2", size === "sm" ? "h-1.5" : "h-2", className)}>
      <div
        data-slot="bar-fill"
        className={cn("animate-bar h-full rounded-full transition-[width] duration-(--dur-base)", fillClassName)}
        style={{ width: `${pct}%`, background: fillClassName ? undefined : TONE_VAR[tone] }}
      />
    </div>
  );
}
