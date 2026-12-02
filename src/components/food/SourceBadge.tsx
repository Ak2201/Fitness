import { SOURCE_LABELS } from "@/lib/food/urls";
import { cn } from "@/lib/utils";

const STYLES: Record<string, string> = {
  usda: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  off: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  custom: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  quick_add: "bg-muted text-muted-foreground",
  recipe: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  builtin: "bg-brand/10 text-brand-text",
};

/** Every food shows where its numbers came from. */
export function SourceBadge({ source, className }: { source: string; className?: string }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center rounded-md px-1.5 py-0.5 text-[11px] font-medium", STYLES[source] ?? STYLES.quick_add, className)}>
      {SOURCE_LABELS[source as keyof typeof SOURCE_LABELS] ?? source}
    </span>
  );
}
