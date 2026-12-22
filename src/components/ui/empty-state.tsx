import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Empty state (spec 4.13): icon + one line + (optionally) one action. No illustrations.
 * - `icon`: a lucide icon component. `children`: the screen's existing sentence, unchanged.
 * - `action`: usually `<Button variant="tonal">` or a link styled with `buttonVariants({ variant: "tonal" })`.
 * - `compact`: no border, less padding (inside a card or tab panel).
 */
export function EmptyState({ icon: Icon, children, action, compact = false, className }: { icon: LucideIcon; children: ReactNode; action?: ReactNode; compact?: boolean; className?: string }) {
  return (
    <div className={cn("grid justify-items-center gap-3 px-6 text-center", compact ? "py-6" : "rounded-2xl border border-dashed border-border-strong/50 py-8", className)}>
      <span className="grid size-11 place-items-center rounded-full bg-surface-2 text-muted-foreground" aria-hidden>
        <Icon className="size-5" />
      </span>
      <p className="max-w-[32ch] text-sm text-muted-foreground">{children}</p>
      {action}
    </div>
  );
}
