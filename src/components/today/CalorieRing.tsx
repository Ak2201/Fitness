import { ProgressRing } from "@/components/ui/progress";
import { HeroNumber } from "@/components/ui/stat";

interface Props {
  eaten: number;
  target: number;
  burned?: number;
}

/** The hero ring: calories eaten vs target. Remaining = target − eaten + burned. */
export function CalorieRing({ eaten, target, burned = 0 }: Props) {
  const pct = target > 0 ? Math.min(eaten / target, 1) : 0;
  const remaining = target - eaten + burned;

  return (
    <ProgressRing value={pct} size={184} stroke={14}>
      <HeroNumber value={remaining.toLocaleString("en-US")} label="kcal remaining" />
      <span className="sr-only">
        {eaten} of {target} kilocalories eaten, {remaining} remaining.
      </span>
    </ProgressRing>
  );
}
