import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The `<summary>` of a `<details className="group …">`, drawn as a small ghost control (36 px visual, 44 px hit
 * area) with a chevron that turns when open. Used for "Show as table" and other in-card disclosures.
 */
export function DisclosureSummary({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <summary
      className={cn(
        "relative -ml-2 inline-flex h-9 w-fit cursor-pointer list-none items-center gap-1 rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors duration-(--dur-fast) select-none after:absolute after:-inset-1 hover:bg-surface-2 hover:text-foreground [&::-webkit-details-marker]:hidden",
        className,
      )}
    >
      {children}
      <ChevronDown className="size-4 shrink-0 transition-transform duration-(--dur-fast) group-open:rotate-180" aria-hidden />
    </summary>
  );
}

/** Classes for the data table behind a chart ("Show as table"). */
export const dataTable = "mt-1 w-full text-left text-sm tabular-nums [&_tbody_tr]:border-t [&_tbody_tr]:border-border/70 [&_td]:py-1.5 [&_th]:py-1.5 [&_th]:font-medium [&_thead]:text-muted-foreground";

/** Chart legend: a static list (`<ul aria-label="Legend">`), one item per series with its swatch. */
export const legendList = "flex flex-wrap gap-x-4 gap-y-1 text-[13px] leading-[18px] text-muted-foreground";
export const legendItem = "flex items-center gap-1.5";

/** The plot area of a chart: 220 px on a phone, 280 px from md up. */
export const chartBox = "h-[220px] w-full md:h-[280px]";
