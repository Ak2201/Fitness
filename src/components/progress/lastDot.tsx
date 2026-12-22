/**
 * Recharts `dot` renderer for a line: a dot on the last point only (the others appear on hover via `activeDot`).
 * A lone point is the last point, so a one-point series is still visible.
 */
export function lastDot(count: number, color: string) {
  const Dot = ({ cx, cy, index }: { cx?: number; cy?: number; index?: number }) =>
    index === count - 1 && cx != null && cy != null ? (
      <circle key={index} cx={cx} cy={cy} r={4} fill={color} stroke="var(--card)" strokeWidth={2} />
    ) : (
      <g key={index} />
    );
  return Dot;
}
