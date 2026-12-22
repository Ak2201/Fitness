import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Class for a link used as a section header's `action`. */
export const sectionActionLink = "inline-flex h-11 items-center gap-1 text-sm font-medium text-brand-text";

/**
 * The one style for every section heading (spec 4.3).
 * - `title`: the `<h2>` text. `id`: goes on the `<h2>` (keep existing ids such as `weight-h`, `quick-start`).
 * - `icon`: a lucide icon component, shown small and muted before the title.
 * - `count`: a muted number after the title.
 * - `action`: a link (use `sectionActionLink`) or a small button at the trailing edge.
 */
export function SectionHeader({ title, id, icon: Icon, count, action, className }: { title: ReactNode; id?: string; icon?: LucideIcon; count?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-h-8 items-center justify-between gap-3", className)}>
      <h2 id={id} className="flex min-w-0 items-center gap-2 text-base font-semibold">
        {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
        {title}
        {count != null && <span className="font-normal text-muted-foreground tabular-nums">{count}</span>}
      </h2>
      {action}
    </div>
  );
}
