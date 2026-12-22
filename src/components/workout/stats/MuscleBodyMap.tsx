import { BodyFigure, type MusclePaint } from "@/components/workout/BodyFigure";
import type { MapMuscle } from "@/lib/workouts/recovery";
import { shareLevel, SHARE_LEVELS, type MuscleShare } from "@/lib/workouts/stats";
import { cn } from "@/lib/utils";
import { muscleName } from "./MuscleSplit";

/**
 * The muscle split drawn on the body: each muscle group shaded by its share of sets (darker = more), relative to the
 * most trained muscle. The figure is decorative for screen readers; the legend and the "Sets per muscle" list next to
 * it say the same in words. Hook-free (server component).
 */

/** Level 1–4: one data colour mixed into the silhouette tone, so it works in light and dark. */
const LEVEL_FILL = [
  "",
  "fill-[color-mix(in_oklch,var(--viz-series-1)_30%,var(--surface-3))]",
  "fill-[color-mix(in_oklch,var(--viz-series-1)_55%,var(--surface-3))]",
  "fill-[color-mix(in_oklch,var(--viz-series-1)_78%,var(--surface-3))]",
  "fill-(--viz-series-1)",
];
const LEVEL_SWATCH = [
  "bg-surface-3",
  "bg-[color-mix(in_oklch,var(--viz-series-1)_30%,var(--surface-3))]",
  "bg-[color-mix(in_oklch,var(--viz-series-1)_55%,var(--surface-3))]",
  "bg-[color-mix(in_oklch,var(--viz-series-1)_78%,var(--surface-3))]",
  "bg-(--viz-series-1)",
];

export function MuscleBodyMap({ muscles }: { muscles: MuscleShare[] }) {
  if (muscles.length === 0) return null;
  const by = new Map(muscles.map((m) => [m.muscle, m]));
  const max = Math.max(...muscles.map((m) => m.share));
  const paint = (muscle: MapMuscle): MusclePaint | null => {
    const m = by.get(muscle);
    const level = m ? shareLevel(m.share, max) : 0;
    if (!m || level === 0) return null;
    return {
      className: cn(LEVEL_FILL[level], "stroke-foreground/45"),
      title: `${muscleName(muscle)}: ${m.sets} ${m.sets === 1 ? "set" : "sets"}, ${Math.round(m.share * 100)}% of sets`,
      data: { "data-level": String(level) },
    };
  };
  return (
    <div className="grid gap-3" data-testid="muscle-body-map">
      <div className="flex justify-center gap-6 rounded-xl bg-surface-2 p-3">
        <BodyFigure label="Front" side="front" paint={paint} />
        <BodyFigure label="Back" side="back" paint={paint} />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs font-medium text-muted-foreground">
        <span aria-hidden>Fewer sets</span>
        <ul className="flex items-center gap-1" aria-label="Body map key: fewer sets to more sets">
          {Array.from({ length: SHARE_LEVELS + 1 }, (_, level) => (
            <li key={level} className={cn("size-4 rounded-sm border border-foreground/20", LEVEL_SWATCH[level])}>
              <span className="sr-only">{level === 0 ? "Not trained" : `Shade ${level} of ${SHARE_LEVELS}`}</span>
            </li>
          ))}
        </ul>
        <span aria-hidden>More sets</span>
      </div>
    </div>
  );
}
