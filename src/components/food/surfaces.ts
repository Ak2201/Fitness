/**
 * Card surfaces as class strings (spec 4.2), for blocks that must stay a `<section>`, `<li>` or `<form>` (the shared
 * `Card` is always a `<div>`). No "use client": server and client files both use these.
 */
export const cardSurface = "rounded-2xl border border-border/70 bg-card text-card-foreground shadow-card";
/** The one hero block of a screen. */
export const heroSurface = "rounded-3xl border border-border/70 bg-card p-5 text-card-foreground shadow-raised";
/** A row inside a card or list group: 56 px, hairline-divided by the parent. */
export const rowSurface =
  "flex min-h-14 w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-(--dur-fast) hover:bg-surface-2 active:bg-surface-3 focus-visible:outline-offset-[-2px]";
/** Inline form error line (spec 4.10). */
export const errorText = "text-[13px] leading-[18px] font-medium text-danger-text";
/** Caption line (13 px, muted). */
export const caption = "text-[13px] leading-[18px] text-muted-foreground";
/** Choice tile (spec 4.9 "selected recipe"): pair it with a check icon or `aria-pressed` / `aria-checked`. */
export function choiceTile(selected: boolean): string {
  return selected
    ? "border border-brand bg-brand-soft text-foreground transition-colors duration-(--dur-fast) active:scale-[0.98]"
    : "border border-border-strong/40 bg-card text-foreground transition-colors duration-(--dur-fast) hover:bg-surface-2 active:scale-[0.98]";
}
