import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Grid of stat tiles (spec 4.5): a `<dl>`, two columns by default. `cols={3}` falls back to two below 360 px.
 * Extra props (`id`, `aria-label`, …) go on the `<dl>`.
 */
export function StatGrid({ children, cols = 2, className, ...rest }: { children: ReactNode; cols?: 2 | 3 | 4; className?: string; id?: string; "aria-label"?: string; "aria-labelledby"?: string }) {
  return (
    <dl
      className={cn(
        "grid gap-3",
        cols === 2 && "grid-cols-2",
        cols === 3 && "grid-cols-3 max-[359px]:grid-cols-2",
        cols === 4 && "grid-cols-2 sm:grid-cols-4",
        className,
      )}
      {...rest}
    >
      {children}
    </dl>
  );
}

/**
 * One stat inside a `StatGrid`: the label (`<dt>`) and value (`<dd>`) share one parent.
 * - `value`: the number, drawn in the display face. A string that already contains its unit ("1,440 kg") is fine:
 *   never rebuild the string to split it.
 * - `unit`: only when the unit is already a separate value.
 * - `hint`: one caption line under the value. `icon`: a small icon element before the label.
 * - `tone`: colours the value for a status (`success` | `warning` | `danger` | `brand`); pair it with words.
 * - `surface`: `"inset"` (default, inside a card) or `"card"` (directly on the page background).
 * - `href`: makes the whole tile a link (the label is the link text).
 */
export function StatTile({
  label,
  value,
  unit,
  hint,
  icon,
  tone,
  href,
  surface = "inset",
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  unit?: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: "brand" | "success" | "warning" | "danger";
  href?: string;
  surface?: "inset" | "card";
  className?: string;
}) {
  const toneClass = tone === "brand" ? "text-brand-text" : tone === "success" ? "text-success-text" : tone === "warning" ? "text-warning-text" : tone === "danger" ? "text-danger-text" : undefined;
  return (
    <div
      className={cn(
        "relative grid min-w-0 content-start gap-1 rounded-xl p-3",
        surface === "card" ? "border border-border/70 bg-card shadow-card" : "bg-surface-2",
        href && "transition-colors duration-(--dur-fast) hover:bg-surface-3 has-focus-visible:outline-2 has-focus-visible:outline-ring",
        className,
      )}
    >
      <dt className="flex items-center gap-1.5 truncate text-[13px] leading-[18px] text-muted-foreground [&_svg]:size-3.5 [&_svg]:shrink-0">
        {icon}
        {href ? (
          <Link href={href} className="truncate after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none">
            {label}
          </Link>
        ) : (
          <span className="truncate">{label}</span>
        )}
      </dt>
      <dd className="min-w-0">
        <span className={cn("type-stat", toneClass)}>{value}</span>
        {unit != null && <span className="type-unit ml-1">{unit}</span>}
        {hint != null && <span className="mt-0.5 block truncate text-[13px] leading-[18px] text-muted-foreground">{hint}</span>}
      </dd>
    </div>
  );
}

/**
 * The one hero number of a screen: `value` in the display face (48 px), `unit` small and muted after it, `label`
 * as a caption below. Used inside rings and at the top of hero cards. For a number that ticks every second use
 * `font-sans text-5xl font-bold tabular-nums` instead (the display face is not for running timers).
 */
export function HeroNumber({ value, unit, label, className }: { value: ReactNode; unit?: ReactNode; label?: ReactNode; className?: string }) {
  return (
    <div className={cn("grid min-w-0 justify-items-center gap-1 text-center", className)}>
      <p className="min-w-0">
        <span className="type-hero">{value}</span>
        {unit != null && <span className="type-unit ml-1">{unit}</span>}
      </p>
      {label != null && <p className="text-[13px] leading-[18px] text-muted-foreground">{label}</p>}
    </div>
  );
}
