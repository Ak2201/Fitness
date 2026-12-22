import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Tone = "neutral" | "brand" | "success" | "warning" | "danger" | "info";
export type IconTileTone = Tone | "water";

const TONES: Record<IconTileTone, string> = {
  neutral: "bg-surface-2 text-muted-foreground",
  brand: "bg-brand-soft text-brand-text",
  success: "bg-success-soft text-success-text",
  warning: "bg-warning-soft text-warning-text",
  danger: "bg-danger-soft text-danger-text",
  info: "bg-info-soft text-info-text",
  water: "bg-info-soft text-water",
};

/**
 * A small square that holds one icon (spec 4.20). Decorative: it is `aria-hidden`.
 * - `size`: `"md"` (36 px, icon 18) or `"lg"` (44 px, icon 22).
 * - `tone`: neutral | brand | success | warning | danger | info | water.
 * - `solid`: the earned-achievement form (orange fill, ink icon); ignores `tone`.
 * - `children`: the icon element, e.g. `<Scale />`.
 */
export function IconTile({
  children,
  tone = "neutral",
  size = "md",
  solid = false,
  className,
}: {
  children: ReactNode;
  tone?: IconTileTone;
  size?: "md" | "lg";
  solid?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center",
        size === "md" ? "size-9 rounded-lg [&_svg]:size-[18px]" : "size-11 rounded-xl [&_svg]:size-[22px]",
        solid ? "bg-brand text-brand-foreground" : TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
