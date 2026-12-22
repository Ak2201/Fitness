import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Class for the track of a segmented control. Apply to the existing `radiogroup` / `tablist` / link row. */
export const segmentedList = "grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-surface-2 p-1";

/** Class for one segment. Apply to the existing `radio` / `tab` / link, passing whether it is the selected one. */
export function segmentedItem(selected: boolean): string {
  return cn(
    "inline-flex h-9 min-w-0 items-center justify-center rounded-lg px-3 text-sm font-medium transition-[color,background-color,box-shadow] duration-(--dur-base)",
    selected ? "bg-card text-foreground shadow-card dark:bg-surface-3" : "text-muted-foreground hover:text-foreground",
  );
}

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: ReactNode;
}

/**
 * Segmented control for 2–4 mutually exclusive values (spec 4.7). A `radiogroup` of `radio` buttons with
 * `aria-checked`; arrow keys move and select, Home/End jump. The track is 44 px tall.
 *
 * For controls that already exist with their own roles (tabs, links), keep their markup and use the
 * `segmentedList` / `segmentedItem(selected)` class helpers instead. No hooks here, so both the component and the
 * helpers can be used from server and client components (`onChange` needs a client parent).
 */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  labelledBy,
  className,
}: {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** Accessible name of the group (or pass `labelledBy`). */
  label?: string;
  labelledBy?: string;
  className?: string;
}) {
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    const current = options.findIndex((o) => o.value === value);
    let next = -1;
    if (step !== 0) next = ((current === -1 ? 0 : current + step) + options.length) % options.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = options.length - 1;
    if (next === -1) return;
    e.preventDefault();
    onChange(options[next].value);
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  };
  const hasSelection = options.some((o) => o.value === value);
  return (
    <div role="radiogroup" aria-label={label} aria-labelledby={labelledBy} className={cn(segmentedList, className)} onKeyDown={onKeyDown}>
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected || (!hasSelection && i === 0) ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={segmentedItem(selected)}
          >
            <span className="truncate">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
