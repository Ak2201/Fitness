/** Moves the item at `from` to index `to` (both clamped); returns a new array. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  const out = [...list];
  if (from < 0 || from >= out.length) return out;
  const target = Math.max(0, Math.min(out.length - 1, to));
  const [item] = out.splice(from, 1);
  out.splice(target, 0, item);
  return out;
}

/**
 * Where a dragged item lands: given each item's top and height (measured when the drag started) and
 * how far the pointer moved, the index whose slot the dragged item's centre is now over.
 */
export function dropIndex(rects: readonly { top: number; height: number }[], from: number, dy: number): number {
  if (from < 0 || from >= rects.length) return from;
  const r = rects[from];
  const centre = r.top + r.height / 2 + dy;
  let to = from;
  for (let i = 0; i < rects.length; i++) {
    if (i === from) continue;
    const mid = rects[i].top + rects[i].height / 2;
    if (i < from && centre < mid) to = Math.min(to, i);
    if (i > from && centre > mid) to = Math.max(to, i);
  }
  return to;
}

/** The ids in their new order are exactly the current ids (no missing, extra or repeated ones). */
export function isSameSet(current: readonly string[], next: readonly string[]): boolean {
  if (current.length !== next.length) return false;
  const a = new Set(current);
  return new Set(next).size === next.length && next.every((id) => a.has(id));
}
