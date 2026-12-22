/**
 * Supersets in a live workout: group an exercise with any others (not only the next one). Members of a group always
 * sit next to each other, because the logger rests only after a group's last exercise.
 */

export interface SupersetItem {
  id: string;
  group: number | null;
}

export type SupersetPlan = { ok: true; order: string[]; changes: { id: string; group: number | null }[] } | { ok: false; error: string };

/** The database allows superset groups 1–15 in one workout. */
export const MAX_SUPERSET_GROUP = 15;

/** The smallest group number not in use, or null when all 15 are taken. */
export function lowestFreeGroup(groups: readonly (number | null)[]): number | null {
  const used = new Set(groups);
  for (let n = 1; n <= MAX_SUPERSET_GROUP; n++) if (!used.has(n)) return n;
  return null;
}

/**
 * Puts `anchorId` and the picked exercises into one superset. The group is the anchor's own, else the first picked
 * exercise's, else a new one; a picked exercise leaves any other group, and a group left with one exercise is undone.
 * The members move together to where the first of them was (in their current order); everything else keeps its order.
 * `list` is the workout's exercises in order.
 */
export function planSuperset(list: readonly SupersetItem[], anchorId: string, pickedIds: readonly string[]): SupersetPlan {
  const anchor = list.find((e) => e.id === anchorId);
  if (!anchor) return { ok: false, error: "That exercise is no longer in this workout." };
  const picked = new Set(pickedIds.filter((id) => id !== anchorId));
  if (picked.size === 0) return { ok: false, error: "Pick at least one exercise." };
  if ([...picked].some((id) => !list.some((e) => e.id === id))) return { ok: false, error: "The exercise list changed. Please try again." };

  const existing = anchor.group ?? list.find((e) => picked.has(e.id) && e.group !== null)?.group ?? null;
  const group = existing ?? lowestFreeGroup(list.map((e) => e.group));
  if (group === null) return { ok: false, error: "That's the most supersets one workout can hold." };

  const isMember = (e: SupersetItem) => e.id === anchorId || picked.has(e.id) || (existing !== null && e.group === existing);
  const next = new Map<string, number | null>(list.map((e) => [e.id, isMember(e) ? group : e.group]));
  // Groups that lost members and now have only one left are undone.
  const counts = new Map<number, number>();
  for (const g of next.values()) if (g !== null) counts.set(g, (counts.get(g) ?? 0) + 1);
  for (const [id, g] of next) if (g !== null && counts.get(g) === 1) next.set(id, null);

  const members = list.filter(isMember);
  const first = list.findIndex(isMember);
  const rest = list.filter((e) => !isMember(e));
  const before = list.slice(0, first).filter((e) => !isMember(e)).length;
  const order = [...rest.slice(0, before), ...members, ...rest.slice(before)].map((e) => e.id);

  const changes = list.filter((e) => next.get(e.id) !== e.group).map((e) => ({ id: e.id, group: next.get(e.id) ?? null }));
  return { ok: true, order, changes };
}

/**
 * Order after taking `id` out of its superset: if it sat between other members, it moves to just after the group's
 * last member so the group stays together. Returns null when nothing needs to move.
 */
export function ungroupOrder(list: readonly SupersetItem[], id: string): string[] | null {
  const me = list.find((e) => e.id === id);
  if (!me || me.group === null) return null;
  const rest = list.filter((e) => e.id !== id);
  const last = rest.map((e) => e.group).lastIndexOf(me.group);
  const first = rest.findIndex((e) => e.group === me.group);
  const at = list.indexOf(me);
  if (first === -1 || at <= first || at > last) return null;
  return [...rest.slice(0, last + 1), me, ...rest.slice(last + 1)].map((e) => e.id);
}

/**
 * After a set in a superset member `from`, the member to go to next: the following one (wrapping round) that still
 * has a set to log. `open[i]` says whether member i has one. Null when no other member has.
 */
export function nextSupersetMember(open: readonly boolean[], from: number): number | null {
  const n = open.length;
  for (let k = 1; k < n; k++) {
    const j = (from + k) % n;
    if (open[j]) return j;
  }
  return null;
}
