/**
 * Class strings shared by the More screens. `Card` renders a `<div>`, and many blocks here are
 * `<section aria-labelledby=…>` that tests select, so the card look is applied to the section itself (spec 4.2).
 */

/** The page grid: the direct child of `<main>`. */
export const pageGrid = "grid grid-cols-[minmax(0,1fr)] gap-6";

/** A default card drawn on a `<section>` / `<form>` (16 px padding, blocks 16 px apart). */
export const cardSection = "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 rounded-2xl border border-border/70 bg-card p-4 text-sm text-card-foreground shadow-card";

/** A block inside a card (form group, note). */
export const insetBlock = "rounded-xl bg-surface-2 p-3";

/** Hint / caption under a field or at the foot of a card. */
export const caption = "text-[13px] leading-[18px] text-muted-foreground";

/** Inline field error text (the element keeps whatever role it had). */
export const fieldErrorText = "text-[13px] leading-[18px] font-medium text-danger-text";
