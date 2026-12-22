import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

const SIZE = 280;
const STROKE = 14;

/**
 * The fasting hero ring (0–1), `min(72vw, 280px)` wide. Decorative: the numbers inside or next to it carry the
 * meaning for screen readers. `done` draws it in the success colour (the words beside it say the goal is reached).
 */
export function FastingRing({ progress, done = false, children, className }: { progress: number; done?: boolean; children?: React.ReactNode; className?: string }) {
  const r = (SIZE - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(1, Math.max(0, progress));
  return (
    <div className={cn("relative grid aspect-square w-[min(72vw,280px)] place-items-center", className)}>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 size-full -rotate-90" aria-hidden>
        <circle cx={SIZE / 2} cy={SIZE / 2} r={r} fill="none" strokeWidth={STROKE} stroke="var(--surface-2)" />
        <circle
          cx={SIZE / 2}
          cy={SIZE / 2}
          r={r}
          fill="none"
          strokeWidth={STROKE}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - p)}
          stroke={done ? "var(--success)" : "var(--brand)"}
          className="animate-ring transition-[stroke-dashoffset] duration-(--dur-base)"
          style={{ "--ring-circumference": c } as CSSProperties}
        />
      </svg>
      <div className="relative grid min-w-0 place-items-center text-center">{children}</div>
    </div>
  );
}
