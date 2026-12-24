import { z } from "zod";

/**
 * My equipment (Phase 19): where you train and what's there, stored in profiles.workout_settings.equipment.
 * Pure and client-safe (no library import): exercises are passed in as { slug, equipment }.
 *
 * An exercise can be done when you have its own equipment (bodyweight needs nothing) and every extra need in
 * EXTRA_NEEDS. Each need is a group of alternatives: [["pull_up_bar", "barbell"]] means a bar or a barbell.
 * The default is a big gym with everything, so existing plans and pickers don't change.
 */

export const EQUIPMENT_ITEMS = [
  "barbell",
  "dumbbell",
  "machine",
  "cable",
  "kettlebell",
  "smith_machine",
  "trap_bar",
  "pull_up_bar",
  "bench",
  "bands",
] as const;
export type EquipmentItem = (typeof EQUIPMENT_ITEMS)[number];

export const ITEM_LABELS: Record<EquipmentItem, string> = {
  barbell: "Barbell and rack",
  dumbbell: "Dumbbells",
  machine: "Machines",
  cable: "Cables",
  kettlebell: "Kettlebells",
  smith_machine: "Smith machine",
  trap_bar: "Trap bar",
  pull_up_bar: "Pull-up / dip bar",
  bench: "Bench",
  bands: "Resistance bands",
};

export const PLACES = ["big_gym", "small_gym", "home_gym", "bodyweight"] as const;
export type Place = (typeof PLACES)[number];

export const PLACE_LABELS: Record<Place, string> = {
  big_gym: "Big gym",
  small_gym: "Small gym",
  home_gym: "Home gym",
  bodyweight: "Bodyweight only",
};

const PLACE_ITEMS: Record<Place, readonly EquipmentItem[]> = {
  big_gym: EQUIPMENT_ITEMS,
  small_gym: ["barbell", "dumbbell", "machine", "cable", "kettlebell", "pull_up_bar", "bench"],
  home_gym: ["barbell", "dumbbell", "kettlebell", "pull_up_bar", "bench", "bands"],
  bodyweight: [],
};

/** The items a place starts with (you can untick or add any of them). */
export function defaultsForPlace(place: Place): EquipmentItem[] {
  return [...PLACE_ITEMS[place]];
}

type Need = readonly EquipmentItem[];
const BAR: Need = ["pull_up_bar"];
const BENCH: Need = ["bench"];
const STATION: Need = ["machine"];
const LOAD: Need = ["dumbbell", "kettlebell", "barbell"];

/**
 * Needs beyond an exercise's own equipment column, by library slug (equipment.test.ts checks every library slug).
 * Left out on purpose: things a chair, step or wall does (bench dips, step-ups, split squats, box jumps).
 */
export const EXTRA_NEEDS: Readonly<Record<string, readonly Need[]>> = {
  // Hanging and dipping
  "pull-up": [BAR],
  "chin-up": [BAR],
  "neutral-grip-pull-up": [BAR],
  "negative-pull-up": [BAR],
  "weighted-pull-up": [BAR, LOAD],
  "weighted-chin-up": [BAR, LOAD],
  "chest-dip": [BAR],
  "weighted-dip": [BAR, LOAD],
  "hanging-knee-raise": [BAR],
  "hanging-leg-raise": [BAR],
  "toes-to-bar": [BAR],
  "dead-hang": [BAR],
  "inverted-row": [["pull_up_bar", "barbell", "smith_machine"]],
  // Lying, seated or supported on a bench
  "barbell-bench-press": [BENCH],
  "dumbbell-bench-press": [BENCH],
  "incline-dumbbell-press": [BENCH],
  "incline-barbell-bench-press": [BENCH],
  "decline-barbell-bench-press": [BENCH],
  "decline-dumbbell-press": [BENCH],
  "smith-machine-bench-press": [BENCH],
  "smith-machine-incline-press": [BENCH],
  "close-grip-bench-press": [BENCH],
  "seated-dumbbell-shoulder-press": [BENCH],
  "seated-barbell-shoulder-press": [BENCH],
  "one-arm-dumbbell-row": [BENCH],
  "chest-supported-row": [BENCH],
  "seal-row": [BENCH],
  "barbell-hip-thrust": [BENCH],
  "dumbbell-hip-thrust": [BENCH],
  "smith-machine-hip-thrust": [BENCH],
  "dumbbell-fly": [BENCH],
  "incline-dumbbell-fly": [BENCH],
  "dumbbell-pullover": [BENCH],
  "incline-dumbbell-curl": [BENCH],
  "spider-curl": [BENCH],
  "skull-crusher": [BENCH],
  "dumbbell-skull-crusher": [BENCH],
  "dumbbell-leg-curl": [BENCH],
  "decline-crunch": [BENCH],
  // A gym station: back-extension bench, glute-ham developer, ropes
  "back-extension": [STATION],
  "weighted-back-extension": [STATION],
  "glute-ham-raise": [STATION],
  "battle-ropes": [STATION],
  // Extra load on a bodyweight move
  "weighted-push-up": [LOAD],
};

const ITEM_SET: ReadonlySet<string> = new Set(EQUIPMENT_ITEMS);
const isItem = (v: unknown): v is EquipmentItem => typeof v === "string" && ITEM_SET.has(v);

export interface ExerciseKit {
  slug: string;
  equipment: string;
}

/** All needs of an exercise (each a group of alternatives). Unknown equipment, as on custom exercises, needs nothing. */
export function needsFor(exercise: ExerciseKit): EquipmentItem[][] {
  const own: EquipmentItem[][] = isItem(exercise.equipment) ? [[exercise.equipment]] : [];
  return [...own, ...(EXTRA_NEEDS[exercise.slug] ?? []).map((n) => [...n])];
}

const asSet = (items: readonly EquipmentItem[] | ReadonlySet<EquipmentItem>): ReadonlySet<EquipmentItem> =>
  items instanceof Set ? items : new Set(items as readonly EquipmentItem[]);

/** Whether you can do an exercise with these items (bodyweight moves without extra needs: always). */
export function canDo(exercise: ExerciseKit, items: readonly EquipmentItem[] | ReadonlySet<EquipmentItem>): boolean {
  const have = asSet(items);
  return needsFor(exercise).every((group) => group.some((i) => have.has(i)));
}

/** One item per unmet need (the first alternative), for "needs a bench" style notes. */
export function missingFor(exercise: ExerciseKit, items: readonly EquipmentItem[] | ReadonlySet<EquipmentItem>): EquipmentItem[] {
  const have = asSet(items);
  return needsFor(exercise)
    .filter((group) => !group.some((i) => have.has(i)))
    .map((group) => group[0]);
}

/** The library without what you can't do (order kept). */
export function filterLibrary<T extends ExerciseKit>(library: readonly T[], items: readonly EquipmentItem[] | ReadonlySet<EquipmentItem>): T[] {
  const have = asSet(items);
  return library.filter((e) => canDo(e, have));
}

/** Every item ticked: nothing is filtered anywhere (the default). */
export function hasEverything(items: readonly EquipmentItem[] | ReadonlySet<EquipmentItem>): boolean {
  const have = asSet(items);
  return EQUIPMENT_ITEMS.every((i) => have.has(i));
}

/** Known items only, each once, in EQUIPMENT_ITEMS order. */
export function normaliseItems(items: readonly unknown[]): EquipmentItem[] {
  const set = new Set(items.filter(isItem));
  return EQUIPMENT_ITEMS.filter((i) => set.has(i));
}

export function sameItems(a: readonly EquipmentItem[], b: readonly EquipmentItem[]): boolean {
  const x = normaliseItems(a);
  const y = normaliseItems(b);
  return x.length === y.length && x.every((v, i) => v === y[i]);
}

// A type (not an interface) so settings stay assignable to the profiles.workout_settings Json column.
export type EquipmentSetting = {
  place: Place;
  items: EquipmentItem[];
};

export const DEFAULT_EQUIPMENT: EquipmentSetting = { place: "big_gym", items: [...EQUIPMENT_ITEMS] };

/**
 * Whatever is stored → a complete setting. Missing or damaged → big gym with everything; a known place without a
 * list → that place's defaults; unknown items are dropped (the rest kept).
 */
export function parseEquipment(raw: unknown): EquipmentSetting {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...DEFAULT_EQUIPMENT, items: [...DEFAULT_EQUIPMENT.items] };
  const r = raw as { place?: unknown; items?: unknown };
  const knownPlace = (PLACES as readonly unknown[]).includes(r.place);
  const place: Place = knownPlace ? (r.place as Place) : "big_gym";
  if (!Array.isArray(r.items)) return { place, items: defaultsForPlace(place) };
  return { place, items: normaliseItems(r.items) };
}

/** Strict check for a save from the settings screen. */
export const equipmentInputSchema = z.object({
  place: z.enum(PLACES),
  items: z.array(z.enum(EQUIPMENT_ITEMS)).max(EQUIPMENT_ITEMS.length * 2),
});

/** Marks picker rows from the library you can't do with your items; your own exercises are never marked. */
export function markUnavailable<T extends ExerciseKit & { custom?: boolean }>(
  list: readonly T[],
  items: readonly EquipmentItem[] | ReadonlySet<EquipmentItem>,
): (T & { unavailable?: boolean })[] {
  const have = asSet(items);
  if (hasEverything(have)) return [...list];
  return list.map((e) => (!e.custom && !canDo(e, have) ? { ...e, unavailable: true } : e));
}

/**
 * Exercises in a plan you can't do with your items (each slug once, in order), for the "needs equipment you don't have"
 * note. Slugs the lookup doesn't know (custom or removed) are left out.
 */
export function unavailableInPlan(
  slugs: readonly string[],
  items: readonly EquipmentItem[] | ReadonlySet<EquipmentItem>,
  lookup: (slug: string) => ExerciseKit | undefined,
): string[] {
  const have = asSet(items);
  if (hasEverything(have)) return [];
  const out: string[] = [];
  for (const slug of slugs) {
    const e = lookup(slug);
    if (e && !out.includes(slug) && !canDo(e, have)) out.push(slug);
  }
  return out;
}
