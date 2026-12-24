import { normaliseItems } from "@/lib/training/equipment";
import { formatDuration } from "@/lib/units";
import { sortPlates } from "./plates";
import type { WorkoutSettings } from "./settings";

/** Rest picker choices in seconds (Off, then 0:30 to 5:00). */
export const REST_CHOICES: readonly number[] = [0, 30, 45, 60, 75, 90, 105, 120, 150, 180, 210, 240, 270, 300];

/** The choices plus a saved value that isn't one of them (so opening and saving never changes it). */
export function restChoices(current: number | null | undefined): number[] {
  const all = current === null || current === undefined ? [...REST_CHOICES] : [...new Set([...REST_CHOICES, current])];
  return all.sort((a, b) => a - b);
}

export function restLabel(seconds: number): string {
  return seconds === 0 ? "Off" : formatDuration(seconds);
}

/** Limits shared by the form and the schema in settings.ts. */
export const LIST_LIMITS = { plate: { max: 12, min: 1 }, bar: { max: 6, min: 1 } } as const;
export const MAX_LIST_WEIGHT = 100;
export const WARMUP_STEP_LIMITS = { min: 1, max: 6, percentMax: 95, repsMax: 30 } as const;

/** A typed plate/bar weight ("2,5" or "2.5") → number, or null. */
export function parseListValue(text: string): number | null {
  const t = text.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Math.round(Number(t) * 100) / 100;
  return Number.isFinite(n) ? n : null;
}

/** Adds a plate (list stays heaviest first) or a bar (added at the end; the first bar stays the default). */
export function addListValue(
  list: readonly number[],
  value: number,
  { kind }: { kind: "plate" | "bar" },
): { ok: true; list: number[] } | { ok: false; error: string } {
  const { max } = LIST_LIMITS[kind];
  if (list.length >= max) return { ok: false, error: `Up to ${max} ${kind}s.` };
  if (!Number.isFinite(value) || value > MAX_LIST_WEIGHT) return { ok: false, error: `Enter a weight up to ${MAX_LIST_WEIGHT}.` };
  if (kind === "plate" ? value <= 0 : value < 0) return { ok: false, error: kind === "plate" ? "A plate has to weigh something." : "A bar can't weigh less than 0." };
  if (list.includes(value)) return { ok: false, error: "That one is already on the list." };
  return { ok: true, list: kind === "plate" ? sortPlates([...list, value]) : [...list, value] };
}

/** Moves item i by delta (−1 up, +1 down); out-of-range moves return the list unchanged (as a copy). */
export function moveItem<T>(list: readonly T[], i: number, delta: number): T[] {
  const j = i + delta;
  const out = [...list];
  if (i < 0 || i >= list.length || j < 0 || j >= list.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

/** Tidies validated settings before they're stored: plates heaviest first and unique, bars unique in their order. */
export function normaliseWorkoutSettings(s: WorkoutSettings): WorkoutSettings {
  const uniq = (l: readonly number[]) => [...new Set(l)];
  return {
    ...s,
    plates: { kg: sortPlates(s.plates.kg), lb: sortPlates(s.plates.lb) },
    bars: { kg: uniq(s.bars.kg), lb: uniq(s.bars.lb) },
    warmupSteps: s.warmupSteps.map((w) => ({ percent: w.percent, reps: w.reps })),
    equipment: { place: s.equipment.place, items: normaliseItems(s.equipment.items) },
  };
}

/** Warm-up step choices: 0 % (the empty bar) to 95 % in 5 % steps, plus a saved value off that grid. */
export function warmupPercentChoices(current?: number): number[] {
  const base = Array.from({ length: 20 }, (_, i) => i * 5);
  return current === undefined ? base : [...new Set([...base, current])].sort((a, b) => a - b);
}

export const WARMUP_REP_CHOICES: readonly number[] = Array.from({ length: WARMUP_STEP_LIMITS.repsMax }, (_, i) => i + 1);

export function warmupPercentLabel(percent: number): string {
  return percent === 0 ? "Empty bar" : `${percent}%`;
}
