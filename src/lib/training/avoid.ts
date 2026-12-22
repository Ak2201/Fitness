import { z } from "zod";

/**
 * Exercises to avoid (More → Workout settings → Exercises to avoid), stored as slugs in workout_settings.avoidExercises.
 * Avoided exercises are left out of the plan builder and of suggested swaps; pickers still offer them with a badge,
 * because the list is a preference, not a ban.
 */

export const MAX_AVOID = 50;
export const avoidSlugSchema = z.string().regex(/^[a-z0-9-]{1,80}$/, "Pick an exercise from the list.");

/** Input of the save action: add or remove one exercise. */
export const avoidChangeSchema = z.object({
  slug: avoidSlugSchema,
  avoid: z.boolean(),
});
export type AvoidChange = z.infer<typeof avoidChangeSchema>;

export type AvoidList = readonly string[];

const asSet = (avoid: AvoidList | ReadonlySet<string>): ReadonlySet<string> => (avoid instanceof Set ? avoid : new Set(avoid as AvoidList));

export function isAvoided(slug: string, avoid: AvoidList | ReadonlySet<string>): boolean {
  return asSet(avoid).has(slug);
}

/** The list without avoided entries (order kept). */
export function withoutAvoided<T extends { slug: string }>(list: readonly T[], avoid: AvoidList | ReadonlySet<string>): T[] {
  const set = asSet(avoid);
  return set.size === 0 ? [...list] : list.filter((e) => !set.has(e.slug));
}

/**
 * Candidates in preference order with avoided ones moved to the very end, so a caller that must fill a slot still can
 * when everything else is used up (the plan builder never fails because of the avoid list).
 */
export function avoidedLast<T extends { slug: string }>(list: readonly T[], avoid: AvoidList | ReadonlySet<string>): T[] {
  const set = asSet(avoid);
  if (set.size === 0) return [...list];
  return [...list.filter((e) => !set.has(e.slug)), ...list.filter((e) => set.has(e.slug))];
}

/** Adds or removes one slug: no duplicates, newest last, capped at MAX_AVOID (adding past the cap is an error). */
export function applyAvoidChange(current: AvoidList, change: AvoidChange): { ok: true; list: string[] } | { ok: false; error: string } {
  const list = current.filter((s, i) => current.indexOf(s) === i);
  if (!change.avoid) return { ok: true, list: list.filter((s) => s !== change.slug) };
  if (list.includes(change.slug)) return { ok: true, list };
  if (list.length >= MAX_AVOID) return { ok: false, error: `You can avoid up to ${MAX_AVOID} exercises.` };
  return { ok: true, list: [...list, change.slug] };
}

/** Avoided exercises used by a ready-made program (each slug once, in program order). */
export function avoidedInProgram(program: { routines: readonly { exercises: readonly { slug: string }[] }[] }, avoid: AvoidList | ReadonlySet<string>): string[] {
  const set = asSet(avoid);
  const out: string[] = [];
  for (const r of program.routines) for (const e of r.exercises) if (set.has(e.slug) && !out.includes(e.slug)) out.push(e.slug);
  return out;
}

/** Marks picker rows that are on the avoid list (they stay selectable). */
export function markAvoided<T extends { slug: string }>(list: readonly T[], avoid: AvoidList | ReadonlySet<string>): (T & { avoided?: boolean })[] {
  const set = asSet(avoid);
  if (set.size === 0) return [...list];
  return list.map((e) => (set.has(e.slug) ? { ...e, avoided: true } : e));
}
