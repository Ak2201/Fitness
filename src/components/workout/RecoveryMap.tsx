import { Activity, ChevronRight } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { formatHoursAgo, MUSCLE_LABELS, type MapMuscle, type RecoveryMuscle, type RecoveryResult, type RecoveryStatus } from "@/lib/workouts/recovery";
import { cn } from "@/lib/utils";
import { BodyFigure, type MusclePaint } from "./BodyFigure";

/**
 * Muscle recovery map: the shared front and back BodyFigure, each muscle group coloured by
 * its status. Colour is never the only cue: "worked" shapes are striped, and the legend, summary line and
 * screen-reader list say the same thing in words.
 */

const STATUS_TEXT: Record<RecoveryStatus, string> = { fresh: "Ready", recovering: "Recovering", worked: "Worked hard" };

const FILL: Record<RecoveryStatus, string> = {
  fresh: "fill-success stroke-foreground/45",
  recovering: "fill-warning stroke-foreground/45",
  worked: "fill-destructive stroke-foreground/45",
};
const SWATCH: Record<RecoveryStatus, string> = {
  fresh: "bg-success",
  recovering: "bg-warning",
  worked: "bg-destructive bg-[image:repeating-linear-gradient(45deg,transparent_0_3px,color-mix(in_oklch,var(--foreground)_45%,transparent)_3px_5px)]",
};

function paintFor(byMuscle: Map<MapMuscle, RecoveryMuscle>) {
  return (muscle: MapMuscle): MusclePaint | null => {
    const r = byMuscle.get(muscle);
    if (!r) return null;
    return {
      className: FILL[r.status],
      title: `${MUSCLE_LABELS[muscle]}: ${STATUS_TEXT[r.status].toLowerCase()}, ${r.percentRecovered}% recovered`,
      data: { "data-status": r.status },
      overlay: r.status === "worked" ? "url(#recovery-hatch)" : undefined,
    };
  };
}

const names = (list: RecoveryMuscle[], withPercent: boolean) =>
  list.map((m) => (withPercent ? `${MUSCLE_LABELS[m.muscle]} (${m.percentRecovered}%)` : MUSCLE_LABELS[m.muscle])).join(", ");

/** "Ready: Chest, Quads · Recovering: Back (60%) · Worked hard: Biceps (20%)". */
export function recoverySummary(result: RecoveryResult): string {
  const by = new Map(result.muscles.map((m) => [m.muscle, m]));
  const ready = result.ready.map((m) => by.get(m)!);
  const recovering = result.muscles.filter((m) => m.status === "recovering").sort((a, b) => a.percentRecovered - b.percentRecovered);
  const worked = result.muscles.filter((m) => m.status === "worked").sort((a, b) => a.percentRecovered - b.percentRecovered);
  const parts: string[] = [];
  if (ready.length) parts.push(`Ready: ${ready.length === result.muscles.length ? "everything" : names(ready, false)}`);
  if (recovering.length) parts.push(`Recovering: ${names(recovering, true)}`);
  if (worked.length) parts.push(`Worked hard: ${names(worked, true)}`);
  return parts.join(" · ");
}

export function RecoveryMap({ result }: { result: RecoveryResult }) {
  const byMuscle = new Map(result.muscles.map((m) => [m.muscle, m]));
  return (
    <section aria-labelledby="recovery-title" className="grid gap-3 overflow-hidden rounded-2xl border border-border/70 bg-card p-4 text-card-foreground shadow-card">
      <div className="flex items-center gap-3">
        <IconTile tone="brand" size="lg">
          <Activity />
        </IconTile>
        <div className="min-w-0 flex-1">
          <h2 id="recovery-title" className="text-base font-semibold">
            Muscle recovery
          </h2>
          <p className="text-[13px] leading-[18px] text-muted-foreground">An estimate from your sets in the last 7 days.</p>
        </div>
      </div>

      {!result.hasData ? (
        <EmptyState icon={Activity} compact className="[&>p]:max-w-[40ch]">
          No strength sets in the last 7 days, so every muscle is ready. Log a workout and your recovery map shows up here.
        </EmptyState>
      ) : (
        <div className="grid gap-3">
          <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
            <defs>
              <pattern id="recovery-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="1.6" height="4" className="fill-foreground/45" />
              </pattern>
            </defs>
          </svg>
          <div className="flex justify-center gap-6 rounded-xl bg-surface-2 p-3">
            <BodyFigure label="Front" side="front" paint={paintFor(byMuscle)} />
            <BodyFigure label="Back" side="back" paint={paintFor(byMuscle)} />
          </div>

          <ul className="flex flex-wrap justify-center gap-2 text-xs font-medium" aria-label="Colour key">
            {(Object.keys(STATUS_TEXT) as RecoveryStatus[]).map((s) => (
              <li key={s} className="flex h-7 items-center gap-1.5 rounded-full bg-surface-2 px-2.5">
                <span className={cn("inline-block size-2.5 rounded-full", SWATCH[s])} aria-hidden />
                {STATUS_TEXT[s]}
              </li>
            ))}
          </ul>

          <p className="text-[13px] leading-[18px] text-muted-foreground" aria-hidden>
            {recoverySummary(result)}
          </p>

          <ul className="sr-only" aria-label="Recovery by muscle">
            {result.muscles.map((m) => (
              <li key={m.muscle}>
                {`${MUSCLE_LABELS[m.muscle]}: ${STATUS_TEXT[m.status].toLowerCase()}, ${m.percentRecovered}% recovered, last trained ${formatHoursAgo(m.hoursSince)}.`}
              </li>
            ))}
          </ul>
        </div>
      )}

      <details className="group -mx-4 border-t border-border/70 px-4 pt-2 text-sm">
        <summary className="-ml-2 flex h-11 w-fit cursor-pointer list-none items-center gap-1.5 rounded-md px-2 font-medium text-foreground transition-colors duration-(--dur-fast) hover:bg-surface-2 [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-4 text-muted-foreground transition-transform duration-(--dur-base) group-open:rotate-90" aria-hidden /> How it works
        </summary>
        <div className="mt-1 grid gap-2 pb-1 text-muted-foreground">
          <p>
            Each working set counts fully for the main muscle and half for helper muscles. Warm-ups, cardio and timed holds don&apos;t count. That load
            fades over time: by half in about a day for small muscles and a day and a half for big ones.
          </p>
          <p>Ready means at least 90% recovered. Recovering is 50–89%. Worked hard is under 50%. Sleep, food and stress also matter, and they aren&apos;t counted here, so listen to your body.</p>
        </div>
      </details>
      <p className="-mt-1 text-[13px] leading-[18px] text-muted-foreground">This is not medical advice.</p>
    </section>
  );
}
