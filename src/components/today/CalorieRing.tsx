interface Props {
  eaten: number;
  target: number;
  burned?: number;
}

/** Ring showing calories eaten vs target. Remaining = target − eaten + burned. */
export function CalorieRing({ eaten, target, burned = 0 }: Props) {
  const size = 168;
  const stroke = 14;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = target > 0 ? Math.min(eaten / target, 1) : 0;
  const remaining = target - eaten + burned;

  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-muted" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="stroke-primary transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <div className="absolute text-center">
        <p className="text-3xl font-semibold tabular-nums">{remaining.toLocaleString("en-US")}</p>
        <p className="text-xs text-muted-foreground">kcal remaining</p>
      </div>
      <span className="sr-only">
        {eaten} of {target} kilocalories eaten, {remaining} remaining.
      </span>
    </div>
  );
}
