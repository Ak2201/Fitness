import { formatNumber, type WeightUnit } from "@/lib/units";

/**
 * The app's own number keypad for the set logger (Phase 16, More → Workout settings → keypad "app"). Everything here
 * works on the text shown in a cell (the user's units), so the logger's existing parsing and saving stay the same.
 */
export type KeypadKind = "weight" | "reps" | "distance" | "duration";
export type KeypadKey = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "." | ":" | "backspace";

/** Decimal places a cell takes: weights and distances show up to 2 (0.25 lb, 1.25 kg, 2.25 km); reps and times none. */
export function decimalsFor(kind: KeypadKind): number {
  return kind === "weight" || kind === "distance" ? 2 : 0;
}

/** Longest whole-number part per kind (weights to 9999, reps to 9999, distances to 99999). */
const MAX_INT: Record<KeypadKind, number> = { weight: 4, reps: 4, distance: 5, duration: 4 };

/** Only weight (plate steps) and reps (±1) have ± keys. */
export const canStep = (kind: KeypadKind) => kind === "weight" || kind === "reps";

function pressTime(text: string, key: KeypadKey): string {
  const parts = text.split(":");
  const last = parts[parts.length - 1];
  if (key === ":") {
    if (parts.length >= 3) return text;
    if (text === "") return "0:";
    return last === "" ? text : `${text}:`;
  }
  if (key === ".") return text;
  // Minutes/seconds after a colon are two digits at most; the first part is capped like other whole numbers.
  if (parts.length > 1 ? last.length >= 2 : last.length >= MAX_INT.duration) return text;
  if (parts.length === 1 && last === "0") return key;
  return text + key;
}

/**
 * The cell's text after one key. `fresh` is true for the first key after the keypad opens on a cell: typing then
 * replaces what was there (backspace still edits it).
 */
export function pressKey(text: string, key: KeypadKey, kind: KeypadKind, fresh = false): string {
  if (key === "backspace") return text.slice(0, -1);
  const base = fresh ? "" : text;
  if (kind === "duration") return pressTime(base, key);
  if (key === ":") return text;
  const decimals = decimalsFor(kind);
  const [int, frac] = base.split(".");
  if (key === ".") {
    if (decimals === 0) return text;
    if (frac !== undefined) return base;
    return base === "" ? "0." : `${base}.`;
  }
  if (frac !== undefined) return frac.length >= decimals ? base : base + key;
  if (int === "0") return key;
  if (int.length >= MAX_INT[kind]) return base;
  return base + key;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** The ± weight step: the smallest pair of the user's plates for that unit (2.5 kg / 5 lb with the standard plates). */
export function plateStep(plates: readonly number[], unit: WeightUnit): number {
  const smallest = Math.min(...plates.filter((p) => Number.isFinite(p) && p > 0));
  return Number.isFinite(smallest) ? round2(smallest * 2) : unit === "kg" ? 2.5 : 5;
}

const parse = (text: string): number | null => {
  const t = text.trim();
  if (t === "" || t === ".") return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

/**
 * The cell's text after a ± key. An empty cell starts from what it shows as a placeholder (the target), else 0.
 * Never below zero; reps stay whole.
 */
export function stepValue(text: string, placeholder: string, delta: number, kind: KeypadKind): string {
  let n = parse(text) ?? parse(placeholder) ?? 0;
  if (kind === "reps") n = Math.round(n);
  const next = Math.max(0, round2(n + delta));
  return formatNumber(kind === "reps" ? Math.round(next) : next, decimalsFor(kind));
}

/** The cell after `current` in reading order, or null after the last one (Next then works like Done). */
export function nextCell(ids: readonly string[], current: string): string | null {
  const i = ids.indexOf(current);
  return i >= 0 && i + 1 < ids.length ? ids[i + 1] : null;
}
