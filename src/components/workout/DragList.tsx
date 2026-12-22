"use client";

import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useRef, useState } from "react";
import { dropIndex, moveItem } from "@/lib/workouts/reorder";
import { cn } from "@/lib/utils";

export interface DragItem {
  key: string;
  label: string;
  detail?: string;
}

interface Drag {
  from: number;
  pointerId: number;
  startY: number;
  dy: number;
  rects: { top: number; height: number }[];
}

/**
 * A list you can put in order by dragging the grip (mouse, touch or pen, via pointer events).
 * The up/down buttons and the arrow keys on the grip do the same without dragging. Other rows
 * slide out of the way only when reduced motion is not requested.
 */
export function DragList({ items, onChange }: { items: readonly DragItem[]; onChange: (next: DragItem[]) => void }) {
  const listRef = useRef<HTMLOListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [announce, setAnnounce] = useState("");

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || to === from) return;
    onChange(moveItem(items, from, to));
    setAnnounce(`${items[from].label} moved to position ${to + 1} of ${items.length}.`);
  };

  const onPointerDown = (i: number) => (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const rows = [...(listRef.current?.children ?? [])] as HTMLElement[];
    const rects = rows.map((r) => {
      const b = r.getBoundingClientRect();
      return { top: b.top, height: b.height };
    });
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDrag({ from: i, pointerId: e.pointerId, startY: e.clientY, dy: 0, rects });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    setDrag({ ...drag, dy: e.clientY - drag.startY });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const to = dropIndex(drag.rects, drag.from, drag.dy);
    setDrag(null);
    move(drag.from, to);
  };

  // While dragging: the dragged row follows the pointer; rows it passes shift by its height.
  const target = drag ? dropIndex(drag.rects, drag.from, drag.dy) : -1;
  const offsetFor = (i: number) => {
    if (!drag) return 0;
    if (i === drag.from) return drag.dy;
    const h = drag.rects[drag.from]?.height ?? 0;
    if (drag.from < target && i > drag.from && i <= target) return -h;
    if (drag.from > target && i < drag.from && i >= target) return h;
    return 0;
  };

  return (
    <>
      <ol ref={listRef} className="grid gap-2" aria-label="Exercise order">
        {items.map((item, i) => {
          const dragging = drag?.from === i;
          return (
            <li
              key={item.key}
              style={{ transform: `translateY(${offsetFor(i)}px)` }}
              className={cn(
                "relative flex min-h-14 items-center gap-1 rounded-xl border border-border/70 bg-card px-1.5 py-1.5",
                dragging ? "z-10 shadow-raised ring-2 ring-brand/50" : drag && "motion-safe:transition-transform motion-safe:duration-150",
              )}
            >
              <button
                type="button"
                aria-label={`Drag to reorder ${item.label}. Arrow keys also move it.`}
                className="grid size-11 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted-foreground hover:bg-surface-2 active:cursor-grabbing"
                onPointerDown={onPointerDown(i)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                    e.preventDefault();
                    move(i, e.key === "ArrowUp" ? i - 1 : i + 1);
                  }
                }}
              >
                <GripVertical className="size-5" aria-hidden />
              </button>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] leading-5 font-medium">{item.label}</span>
                {item.detail && <span className="block truncate text-[13px] leading-[18px] text-muted-foreground">{item.detail}</span>}
              </span>
              <button
                type="button"
                aria-label={`Move ${item.label} up`}
                disabled={i === 0}
                onClick={() => move(i, i - 1)}
                className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors duration-(--dur-fast) hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-45"
              >
                <ArrowUp className="size-4" aria-hidden />
              </button>
              <button
                type="button"
                aria-label={`Move ${item.label} down`}
                disabled={i === items.length - 1}
                onClick={() => move(i, i + 1)}
                className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors duration-(--dur-fast) hover:bg-surface-2 disabled:pointer-events-none disabled:opacity-45"
              >
                <ArrowDown className="size-4" aria-hidden />
              </button>
            </li>
          );
        })}
      </ol>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>
    </>
  );
}
