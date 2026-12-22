import type { MapMuscle } from "@/lib/workouts/recovery";

/**
 * A simple front and back body made of abstract shapes (our own layout), shared by the recovery map and the
 * statistics muscle split. The caller paints each muscle group; muscles it returns nothing for stay as the neutral
 * silhouette. Hook-free, so it renders on the server.
 */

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
  const c = "fill-surface-3 stroke-border-strong/40";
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

/** How one muscle group is drawn. */
export interface MusclePaint {
  /** Fill/stroke classes for the shapes. */
  className: string;
  /** Hover text (SVG <title>). */
  title: string;
  /** Extra data-* attributes on the muscle's group (for tests and styling). */
  data?: Record<`data-${string}`, string>;
  /** A pattern fill drawn on top (e.g. "url(#recovery-hatch)"), so colour is never the only cue. */
  overlay?: string;
}

export function BodyFigure({ label, side, paint }: { label: string; side: "front" | "back"; paint: (muscle: MapMuscle) => MusclePaint | null }) {
  const layout = side === "front" ? FRONT : BACK;
  return (
    <figure className="grid justify-items-center gap-1">
      <svg viewBox="0 0 120 230" className="h-52 w-auto sm:h-60" aria-hidden focusable="false">
        <Silhouette />
        {layout.map(([muscle, shapes]) => {
          const p = paint(muscle);
          if (!p) return null;
          return (
            <g key={muscle} data-muscle={muscle} {...p.data}>
              <title>{p.title}</title>
              {shapes.map((shape, i) => (
                <ShapeEl key={i} shape={shape} className={p.className} />
              ))}
              {p.overlay && shapes.map((shape, i) => <ShapeEl key={`h${i}`} shape={shape} fill={p.overlay} className="stroke-none" />)}
            </g>
          );
        })}
      </svg>
      <figcaption className="type-overline text-muted-foreground">{label}</figcaption>
    </figure>
  );
}
