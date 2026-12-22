import { Activity, ChevronRight } from "lucide-react";
import { formatHoursAgo, MUSCLE_LABELS, type MapMuscle, type RecoveryMuscle, type RecoveryResult, type RecoveryStatus } from "@/lib/workouts/recovery";
import { cn } from "@/lib/utils";

/**
 * Muscle recovery map: a simple front and back body made of abstract shapes, each muscle group coloured by
 * its status. Colour is never the only cue: "worked" shapes are striped, and the legend, summary line and
 * screen-reader list say the same thing in words.
 */

const STATUS_TEXT: Record<RecoveryStatus, string> = { fresh: "Ready", recovering: "Recovering", worked: "Worked hard" };

const FILL: Record<RecoveryStatus, string> = {
  fresh: "fill-emerald-500 stroke-emerald-800 dark:fill-emerald-400 dark:stroke-emerald-100",
  recovering: "fill-amber-400 stroke-amber-800 dark:fill-amber-300 dark:stroke-amber-50",
  worked: "fill-rose-500 stroke-rose-900 dark:fill-rose-400 dark:stroke-rose-50",
};
const SWATCH: Record<RecoveryStatus, string> = {
  fresh: "bg-emerald-500 border-emerald-800 dark:bg-emerald-400 dark:border-emerald-100",
  recovering: "bg-amber-400 border-amber-800 dark:bg-amber-300 dark:border-amber-50",
  worked: "bg-rose-500 border-rose-900 dark:bg-rose-400 dark:border-rose-50 bg-[image:repeating-linear-gradient(45deg,transparent_0_3px,rgb(0_0_0/0.35)_3px_5px)]",
};

type Shape = { kind: "ellipse"; cx: number; cy: number; rx: number; ry: number } | { kind: "rect"; x: number; y: number; w: number; h: number; r: number } | { kind: "poly"; points: string };

const pair = (make: (side: -1 | 1) => Shape): Shape[] => [make(-1), make(1)];
const ell = (cx: number, cy: number, rx: number, ry: number): Shape => ({ kind: "ellipse", cx, cy, rx, ry });
const rect = (x: number, y: number, w: number, h: number, r = 4): Shape => ({ kind: "rect", x, y, w, h, r });

/** Our own abstract layout on a 120 × 230 grid, centre line x = 60. */
const FRONT: [MapMuscle, Shape[]][] = [
  ["shoulders", pair((s) => ell(60 + s * 25, 50, 9, 8))],
  ["chest", pair((s) => rect(s < 0 ? 42 : 61, 46, 17, 19, 6))],
  ["biceps", pair((s) => ell(60 + s * 35.5, 76, 5.5, 13))],
  ["forearms", pair((s) => ell(60 + s * 40, 107, 5, 14))],
  ["abs", [rect(49, 69, 22, 40, 6)]],
  ["quads", pair((s) => rect(s < 0 ? 42 : 62, 124, 16, 48, 7))],
  ["calves", pair((s) => ell(60 + s * 10, 197, 6, 17))],
];
const BACK: [MapMuscle, Shape[]][] = [
  ["traps", [{ kind: "poly", points: "47,44 73,44 68,56 52,56" }]],
  ["rear_delts", pair((s) => ell(60 + s * 25, 50, 9, 8))],
  ["back", [rect(44, 57, 32, 13, 4)]],
  ["lats", [{ kind: "poly", points: "42,71 58,71 56,92 47,92" }, { kind: "poly", points: "62,71 78,71 73,92 64,92" }]],
  ["triceps", pair((s) => ell(60 + s * 35.5, 76, 5.5, 13))],
  ["forearms", pair((s) => ell(60 + s * 40, 107, 5, 14))],
  ["lower_back", [rect(50, 94, 20, 14, 4)]],
  ["glutes", pair((s) => ell(60 + s * 9.5, 120, 9, 9))],
  ["hamstrings", pair((s) => rect(s < 0 ? 42 : 62, 133, 16, 40, 7))],
  ["calves", pair((s) => ell(60 + s * 10, 197, 6, 17))],
];

function ShapeEl({ shape, className, fill }: { shape: Shape; className?: string; fill?: string }) {
  const common = { className, fill, strokeWidth: 1 };
  if (shape.kind === "ellipse") return <ellipse cx={shape.cx} cy={shape.cy} rx={shape.rx} ry={shape.ry} {...common} />;
  if (shape.kind === "rect") return <rect x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.r} {...common} />;
  return <polygon points={shape.points} strokeLinejoin="round" {...common} />;
}

/** The neutral silhouette the muscle shapes sit on. */
function Silhouette() {
  const c = "fill-muted stroke-border";
  return (
    <g className={c} strokeWidth={1}>
      <circle cx={60} cy={20} r={12} />
      <rect x={54} y={30} width={12} height={10} rx={3} />
      <rect x={36} y={40} width={48} height={74} rx={14} />
      <rect x={22} y={44} width={14} height={78} rx={7} transform="rotate(8 29 44)" />
      <rect x={84} y={44} width={14} height={78} rx={7} transform="rotate(-8 91 44)" />
      <rect x={40} y={108} width={40} height={22} rx={8} />
      <rect x={40} y={118} width={19} height={102} rx={8} />
      <rect x={61} y={118} width={19} height={102} rx={8} />
    </g>
  );
}

function Figure({ label, layout, byMuscle }: { label: string; layout: [MapMuscle, Shape[]][]; byMuscle: Map<MapMuscle, RecoveryMuscle> }) {
  return (
    <figure className="grid justify-items-center gap-1">
      <svg viewBox="0 0 120 230" className="h-52 w-auto sm:h-60" aria-hidden focusable="false">
        <Silhouette />
        {layout.map(([muscle, shapes]) => {
          const r = byMuscle.get(muscle);
          if (!r) return null;
          return (
            <g key={muscle} data-muscle={muscle} data-status={r.status}>
              <title>{`${MUSCLE_LABELS[muscle]}: ${STATUS_TEXT[r.status].toLowerCase()}, ${r.percentRecovered}% recovered`}</title>
              {shapes.map((shape, i) => (
                <ShapeEl key={i} shape={shape} className={FILL[r.status]} />
              ))}
              {r.status === "worked" && shapes.map((shape, i) => <ShapeEl key={`h${i}`} shape={shape} fill="url(#recovery-hatch)" className="stroke-none" />)}
            </g>
          );
        })}
      </svg>
      <figcaption className="text-xs font-medium text-muted-foreground">{label}</figcaption>
    </figure>
  );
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
    <section aria-labelledby="recovery-title" className="overflow-hidden rounded-3xl border bg-card">
      <div className="flex items-center gap-3 px-4 pt-3.5 pb-2">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand/10 text-brand-text" aria-hidden>
          <Activity className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="recovery-title" className="font-semibold">
            Muscle recovery
          </h2>
          <p className="text-sm text-muted-foreground">An estimate from your sets in the last 7 days.</p>
        </div>
      </div>

      {!result.hasData ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">No strength sets in the last 7 days, so every muscle is ready. Log a workout and your recovery map shows up here.</p>
      ) : (
        <div className="grid gap-3 px-4 pb-4">
          <svg width="0" height="0" className="absolute" aria-hidden focusable="false">
            <defs>
              <pattern id="recovery-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="1.6" height="4" className="fill-black/40" />
              </pattern>
            </defs>
          </svg>
          <div className="flex justify-center gap-6">
            <Figure label="Front" layout={FRONT} byMuscle={byMuscle} />
            <Figure label="Back" layout={BACK} byMuscle={byMuscle} />
          </div>

          <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs" aria-label="Colour key">
            {(Object.keys(STATUS_TEXT) as RecoveryStatus[]).map((s) => (
              <li key={s} className="flex items-center gap-1.5">
                <span className={cn("inline-block size-3 rounded-sm border", SWATCH[s])} aria-hidden />
                {STATUS_TEXT[s]}
              </li>
            ))}
          </ul>

          <p className="text-sm" aria-hidden>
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

      <details className="group border-t px-4 py-3 text-sm">
        <summary className="flex cursor-pointer list-none items-center gap-1 font-medium text-brand-text [&::-webkit-details-marker]:hidden">
          <ChevronRight className="size-4 transition-transform group-open:rotate-90" aria-hidden /> How it works
        </summary>
        <div className="mt-2 grid gap-2 text-muted-foreground">
          <p>
            Each working set counts fully for the main muscle and half for helper muscles. Warm-ups, cardio and timed holds don&apos;t count. That load
            fades over time: by half in about a day for small muscles and a day and a half for big ones.
          </p>
          <p>Ready means at least 90% recovered. Recovering is 50–89%. Worked hard is under 50%. Sleep, food and stress also matter, and they aren&apos;t counted here, so listen to your body.</p>
        </div>
      </details>
      <p className="px-4 pb-3 text-xs text-muted-foreground">This is not medical advice.</p>
    </section>
  );
}
