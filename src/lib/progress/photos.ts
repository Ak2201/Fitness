/** Size to resize a photo to before upload: the long side at most `max` pixels, never enlarged. */
export function fitWithin(width: number, height: number, max = 1600): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/** Photos grouped by day (newest first) with one slot per pose, for the gallery and compare view. */
export function groupPhotosByDay<T extends { takenOn: string; pose: string }>(photos: readonly T[]): { date: string; photos: T[] }[] {
  const days = new Map<string, T[]>();
  for (const p of [...photos].sort((a, b) => b.takenOn.localeCompare(a.takenOn))) {
    days.set(p.takenOn, [...(days.get(p.takenOn) ?? []), p]);
  }
  const order = ["front", "side", "back"];
  return [...days].map(([date, list]) => ({ date, photos: list.sort((a, b) => order.indexOf(a.pose) - order.indexOf(b.pose)) }));
}
