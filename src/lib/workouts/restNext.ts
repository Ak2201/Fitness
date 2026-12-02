/** One exercise of the group the rest timer starts after, with its next unticked set ("set 2 · 60 kg × 8"). */
export interface RestNextMember {
  name: string;
  next: string | undefined;
}

/**
 * The rest timer's "Next:" line. `group` is the saved exercise alone, or its whole superset in order
 * (rest only starts after the superset's last exercise). In a superset the round starts again from
 * the first exercise that still has sets, so that one is named.
 */
export function restNextLabel(group: readonly RestNextMember[], savedIndex: number): string | undefined {
  if (group.length <= 1) {
    const next = group[savedIndex]?.next;
    return next ? `Next: ${next}` : undefined;
  }
  const member = group.find((m) => m.next);
  return member ? `Next: ${member.name} ${member.next}` : undefined;
}
