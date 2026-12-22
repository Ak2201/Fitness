import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** A row of chips that scrolls sideways and bleeds to the screen edge without widening the page (36 px chips in a 44 px band). */
export const chipRowScroll = "-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]";
/** A row of chips that wraps. */
export const chipRowWrap = "flex flex-wrap gap-2 py-1";

/** Chip classes for existing markup (labels around checkboxes, radios, links). A selected chip is ink, not orange. */
export function chipClasses({ selected = false, disabled = false }: { selected?: boolean; disabled?: boolean } = {}): string {
  return cn(
    "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors duration-(--dur-fast) active:scale-[0.98]",
    selected ? "border-transparent bg-foreground text-background" : "border-border-strong/40 bg-card text-foreground hover:bg-surface-2",
    disabled && "pointer-events-none opacity-45",
  );
}

/**
 * Filter chip (spec 4.8): a toggle `<button>` with `aria-pressed`. Pass `selected`; everything else is a normal
 * button prop (`onClick`, `aria-label`, `disabled`, …). For chart series, put an 8 px colour dot inside as a child.
 * Static tags use `Badge` instead. No hooks, so it works in server and client components.
 */
export function Chip({ selected = false, className, type = "button", disabled, ...props }: ComponentProps<"button"> & { selected?: boolean }) {
  return <button type={type} aria-pressed={selected} disabled={disabled} className={cn(chipClasses({ selected, disabled }), className)} {...props} />;
}
