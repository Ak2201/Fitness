"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { demoBounds, demoStage, familyOf, frame, STILL_AT } from "@/lib/exercises/demo/engine";
import { demoAriaLabel, demoCues } from "@/lib/exercises/demo/mapping";
import { VIEW_H, VIEW_W } from "@/lib/exercises/demo/skeleton";
import type { DemoSpec, Shape, Tone } from "@/lib/exercises/demo/types";
import { cn } from "@/lib/utils";

/** Theme classes per drawing tone: our tokens, so light and dark both work. */
const STROKE: Record<Tone, string> = {
  body: "stroke-demo-body",
  bodyFar: "stroke-demo-body-far",
  bodyLight: "stroke-demo-body-light",
  skin: "stroke-demo-body",
  outline: "stroke-demo-outline",
  muscle: "stroke-demo-muscle",
  muscleFar: "stroke-demo-muscle-far",
  muscleSoft: "stroke-demo-muscle-soft",
  cushion: "stroke-demo-cushion",
  shadow: "stroke-none",
  floor: "stroke-none",
  gear: "stroke-brand-text",
  gearSoft: "stroke-brand-soft",
  scene: "stroke-border-strong",
  sceneFill: "stroke-border-strong",
  ground: "stroke-border-strong",
  cable: "stroke-muted-foreground",
};
const FILL: Record<Tone, string> = {
  body: "fill-demo-body",
  bodyFar: "fill-demo-body-far",
  bodyLight: "fill-demo-body-light",
  skin: "fill-demo-body",
  outline: "fill-demo-outline",
  muscle: "fill-demo-muscle",
  muscleFar: "fill-demo-muscle-far",
  muscleSoft: "fill-demo-muscle-soft",
  cushion: "fill-demo-cushion",
  shadow: "fill-demo-shadow",
  floor: "fill-demo-floor",
  gear: "fill-brand-text",
  gearSoft: "fill-brand-soft",
  scene: "fill-border-strong",
  sceneFill: "fill-surface-3",
  ground: "fill-border-strong",
  cable: "fill-muted-foreground",
};

/** Figure tones are drawn as plain fills: their round joints and bands must line up exactly. */
const FIGURE: ReadonlySet<Tone> = new Set(["body", "bodyFar", "bodyLight", "skin", "outline", "muscle", "muscleFar", "muscleSoft", "shadow", "floor"]);

function ShapeEl({ s }: { s: Shape }) {
  if (s.type === "line") {
    return (
      <line
        x1={s.x1}
        y1={s.y1}
        x2={s.x2}
        y2={s.y2}
        strokeWidth={s.w}
        strokeLinecap="round"
        className={cn(STROKE[s.tone], s.tone === "ground" && "opacity-60")}
      />
    );
  }
  if (s.type === "circle") {
    return s.fill ? (
      <circle cx={s.cx} cy={s.cy} r={s.r} className={FILL[s.tone]} />
    ) : (
      <circle cx={s.cx} cy={s.cy} r={s.r} fill="none" strokeWidth={s.w ?? 1} className={STROKE[s.tone]} />
    );
  }
  if (FIGURE.has(s.tone) && s.fill) return <polygon points={s.points.map((p) => `${p.x},${p.y}`).join(" ")} className={FILL[s.tone]} />;
  return (
    <polygon
      points={s.points.map((p) => `${p.x},${p.y}`).join(" ")}
      strokeWidth={s.w ?? 1}
      strokeLinejoin="round"
      className={cn(s.fill ? FILL[s.tone] : "fill-none", STROKE[s.tone === "sceneFill" ? "scene" : s.tone])}
    />
  );
}

type Merged = { type: "path"; d: string; tone: Tone };
const r2 = (n: number) => Math.round(n * 100) / 100;
/** A polygon as a path, always clockwise, so overlapping parts of one colour join under the nonzero fill rule. */
function polyPath(points: readonly { x: number; y: number }[]): string {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a.x * b.y - b.x * a.y;
  }
  const pts = area < 0 ? [...points].reverse() : points;
  return `M${pts.map((p) => `${r2(p.x)} ${r2(p.y)}`).join("L")}Z`;
}
/** A circle as a path, clockwise like polyPath. */
const circlePath = (cx: number, cy: number, r: number) =>
  `M${r2(cx - r)} ${r2(cy)}a${r2(r)} ${r2(r)} 0 1 1 ${r2(2 * r)} 0a${r2(r)} ${r2(r)} 0 1 1 ${r2(-2 * r)} 0Z`;

/**
 * Joins runs of filled figure shapes of one colour into a single path: the same picture with far fewer SVG elements
 * (a list of thumbnails would otherwise draw tens of thousands).
 */
export function mergeShapes(shapes: readonly Shape[]): (Shape | Merged)[] {
  const out: (Shape | Merged)[] = [];
  for (const s of shapes) {
    const filled = (s.type === "poly" || s.type === "circle") && s.fill && FIGURE.has(s.tone);
    if (!filled) {
      out.push(s);
      continue;
    }
    const d = s.type === "poly" ? polyPath(s.points) : s.type === "circle" ? circlePath(s.cx, s.cy, s.r) : "";
    const last = out[out.length - 1];
    if (last && last.type === "path" && last.tone === s.tone) last.d += d;
    else out.push({ type: "path", d, tone: s.tone });
  }
  return out;
}

/** The drawing for one moment of the loop. */
export function DemoFrame({ spec, t, className, crop = false }: { spec: DemoSpec; t: number; className?: string; crop?: boolean | "stage" }) {
  const shapes = useMemo(() => mergeShapes(frame(spec, t).shapes), [spec, t]);
  const box = useMemo(() => (crop === "stage" ? demoStage(spec) : crop ? demoBounds(spec) : { x: 0, y: 0, w: VIEW_W, h: VIEW_H }), [crop, spec]);
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className={className} aria-hidden focusable="false">
      {shapes.map((s, i) => (s.type === "path" ? <path key={i} d={s.d} className={FILL[s.tone]} /> : <ShapeEl key={i} s={s} />))}
    </svg>
  );
}

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(REDUCE).matches;
}

/**
 * Runs the loop while `playing` and returns the loop position (0–1). When it stops, the position stays where it was,
 * or goes back to `restAt` with `reset` (thumbnails return to their resting pose). A new `restAt` always applies.
 */
function useLoop(playing: boolean, duration: number, restAt: number, reset = false): number {
  const [live, setLive] = useState<{ t: number; base: number } | null>(null);
  const liveRef = useRef(live);
  useEffect(() => {
    if (!playing) return;
    const prev = liveRef.current;
    const from = prev && prev.base === restAt && !reset ? prev.t : restAt;
    let raf = 0;
    let last = 0;
    const begin = performance.now() - from * duration;
    const tick = (now: number) => {
      // About 30 frames a second is plenty for a demo and kinder to batteries.
      if (now - last >= 33) {
        last = now;
        const next = { t: Math.round((((((now - begin) / duration) % 1) + 1) % 1) * 1000) / 1000, base: restAt };
        liveRef.current = next;
        setLive(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, duration, restAt, reset]);
  if (!live || live.base !== restAt || (!playing && reset)) return restAt;
  return live.t;
}

const REDUCE = "(prefers-reduced-motion: reduce)";
function subscribeMotion(onChange: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => undefined;
  const mq = window.matchMedia(REDUCE);
  mq.addEventListener?.("change", onChange);
  return () => mq.removeEventListener?.("change", onChange);
}
/** The reduced-motion setting; null while it is unknown (server render and hydration), so nothing plays yet. */
function useReducedMotion(): boolean | null {
  return useSyncExternalStore(subscribeMotion, prefersReducedMotion, () => null);
}

/** True while the element is on screen (always true where IntersectionObserver is missing). */
function useOnScreen(ref: React.RefObject<Element | null>): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "40px" });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return visible;
}

/**
 * An animated exercise demo that loops like a GIF, drawn as inline SVG (nothing downloaded). Plays while on screen
 * and pauses off screen; with reduced motion it shows the working position still, with a Play button. A custom
 * exercise's own picture (`imageUrl`) is shown instead of the drawing when there is one.
 */
export function ExerciseDemo({
  spec,
  name,
  imageUrl: imageUrlProp,
  showCues = true,
  className,
}: {
  spec: DemoSpec;
  name: string;
  imageUrl?: string | null;
  showCues?: boolean;
  className?: string;
}) {
  const f = familyOf(spec);
  const ref = useRef<HTMLDivElement>(null);
  const onScreen = useOnScreen(ref);
  const motion = useReducedMotion();
  const ready = motion !== null;
  const reduced = motion === true;
  const [userPaused, setUserPaused] = useState<boolean | null>(null);
  const cuesId = useId();

  // Reduced motion starts paused; anyone can pause or play.
  const paused = userPaused ?? reduced;
  const still = reduced ? STILL_AT(f) : 0;
  // A picture link that expired or failed to load falls back to the drawn demo.
  const [broken, setBroken] = useState<string | null>(null);
  const imageUrl = imageUrlProp && imageUrlProp !== broken ? imageUrlProp : null;
  const t = useLoop(ready && !imageUrl && !paused && onScreen, f.duration, still);
  const label = imageUrl ? `Your picture of ${name}` : demoAriaLabel(name, spec);
  const cues = demoCues(spec);

  return (
    <div className={cn("grid gap-3", className)}>
      <div ref={ref} className="relative overflow-hidden rounded-xl border border-border bg-card">
        {imageUrl ? (
          /* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage */
          <img src={imageUrl} alt={label} className="aspect-[4/3] w-full object-contain" onError={() => setBroken(imageUrl)} />
        ) : (
          <div role="img" aria-label={label} aria-describedby={showCues ? cuesId : undefined}>
            <DemoFrame spec={spec} t={t} className="aspect-[4/3] w-full" crop="stage" />
          </div>
        )}
        {!imageUrl && (
          <button
            type="button"
            onClick={() => setUserPaused(!paused)}
            aria-pressed={!paused}
            aria-label={paused ? `Play the ${name} demo` : `Pause the ${name} demo`}
            className="absolute right-2 bottom-2 grid size-11 place-items-center rounded-full border border-border bg-background/90 text-foreground shadow-card transition-colors duration-(--dur-fast) hover:bg-surface-2"
          >
            {paused ? <Play className="size-5" aria-hidden /> : <Pause className="size-5" aria-hidden />}
          </button>
        )}
      </div>
      {showCues && (
        <div className="grid gap-2">
          <h3 className="text-sm font-semibold">Form cues</h3>
          <ol id={cuesId} className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
            {cues.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ol>
          <p className="text-[13px] leading-[18px] text-muted-foreground">This is not medical advice.</p>
        </div>
      )}
    </div>
  );
}

/**
 * A small still thumbnail (the working position) for list rows. Decorative: the row already names the exercise. It plays
 * while its row (the nearest `[data-demo-host]`) is hovered or has keyboard focus, unless motion is reduced.
 */
export function ExerciseDemoThumb({ spec, imageUrl, className }: { spec: DemoSpec; imageUrl?: string | null; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [active, setActive] = useState(false);
  const f = familyOf(spec);
  useEffect(() => {
    const host = ref.current?.closest("[data-demo-host]") ?? ref.current?.parentElement;
    if (!host || prefersReducedMotion()) return;
    const on = () => setActive(true);
    const off = () => setActive(false);
    host.addEventListener("pointerenter", on);
    host.addEventListener("pointerleave", off);
    host.addEventListener("focusin", on);
    host.addEventListener("focusout", off);
    return () => {
      host.removeEventListener("pointerenter", on);
      host.removeEventListener("pointerleave", off);
      host.removeEventListener("focusin", on);
      host.removeEventListener("focusout", off);
    };
  }, []);
  // A link that expired (the logger stays open for a long time) or failed to load falls back to the drawing.
  const [broken, setBroken] = useState<string | null>(null);
  const picture = imageUrl && imageUrl !== broken ? imageUrl : null;
  // At rest a thumbnail shows the working position (the bottom of a squat), which reads better small than the start.
  const t = useLoop(active && !picture, f.duration, STILL_AT(f), true);
  return (
    <span ref={ref} aria-hidden className={cn("block overflow-hidden rounded-lg bg-surface-2", className)}>
      {picture ? (
        /* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage */
        <img src={picture} alt="" className="size-full object-cover" loading="lazy" onError={() => setBroken(picture)} />
      ) : (
        <DemoFrame spec={spec} t={t} className="size-full" crop />
      )}
    </span>
  );
}
