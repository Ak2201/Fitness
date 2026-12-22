import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** The card look for hand-built blocks that keep their own element (`<section>`, `<li>`, `<p>`). */
export const cardSurface = "rounded-2xl border border-border/70 bg-card shadow-card";

/**
 * One stat inside a `StatGrid` (a `<dl>`), drawn as a card on the page background.
 * Like `StatTile`, but the label text sits directly in the `<dt>` (so the label's parent holds the value too, which
 * the Statistics test relies on) and a long label wraps instead of being cut.
 * - `size="sm"`: a smaller number, for three tiles in a row at phone width.
 * - `hint`: one caption line under the value. `icon`: a small icon element before the label.
 */
export function StatCell({ label, value, hint, icon, size = "md" }: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; size?: "sm" | "md" }) {
  return (
    <div className={cn("grid min-w-0 content-start gap-1 p-3", cardSurface, "rounded-xl")}>
      <dt className="text-[13px] leading-[18px] text-muted-foreground [&_svg]:mr-1 [&_svg]:inline [&_svg]:size-3.5 [&_svg]:align-[-2px]">
        {icon}
        {label}
      </dt>
      <dd className="min-w-0">
        <span className="type-stat">{size === "sm" ? <span className="text-xl">{value}</span> : value}</span>
        {hint != null && <span className="mt-0.5 block text-[13px] leading-[18px] text-muted-foreground">{hint}</span>}
      </dd>
    </div>
  );
}
