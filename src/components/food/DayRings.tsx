import { Dumbbell, Moon } from "lucide-react";
import { cn } from "@/lib/utils";

/** A progress ring; `value` / `target` fills it (capped), over-target turns the ring red. */
function Ring({ value, target, size, stroke, color, children }: { value: number; target: number; size: number; stroke: number; color: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = target > 0 ? Math.min(1, value / target) : 0;
  const over = target > 0 && value > target * 1.05;
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={over ? "var(--destructive)" : color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - p)}
          className="transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}

export interface DayRingsProps {
  eaten: number;
  burned: number;
  target: number;
  dayType: "training" | "rest" | null;
  macros: { label: string; value: number; target: number; color: string }[];
}

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

/** Calories left as a big ring, eaten and burned beside it, then protein / carbs / fat rings. */
export function DayRings({ eaten, burned, target, dayType, macros }: DayRingsProps) {
  const left = Math.round(target - eaten);
  return (
    <section aria-label="Today's calories and macros" className="grid gap-4 rounded-3xl border bg-card p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="text-center">
          <p className="text-xl font-semibold tabular-nums">{fmt(eaten)}</p>
          <p className="text-xs text-muted-foreground">eaten</p>
        </div>
        <Ring value={eaten} target={target} size={156} stroke={12} color="var(--brand)">
          <div>
            <p className={cn("text-3xl font-bold tabular-nums", left < 0 && "text-destructive")}>{fmt(Math.abs(left))}</p>
            <p className="text-xs text-muted-foreground">{left < 0 ? "kcal over" : "kcal left"}</p>
          </div>
        </Ring>
        <div className="text-center">
          <p className="text-xl font-semibold tabular-nums">{fmt(burned)}</p>
          <p className="text-xs text-muted-foreground">burned</p>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {macros.map((m) => (
          <div key={m.label} className="flex flex-col items-center gap-1">
            <Ring value={m.value} target={m.target} size={64} stroke={7} color={m.color}>
              <span className="text-xs font-semibold tabular-nums">{m.target > 0 ? Math.round((m.value / m.target) * 100) : 0}%</span>
            </Ring>
            <p className="text-sm font-medium">{m.label}</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {Math.round(m.value)} / {m.target} g
            </p>
          </div>
        ))}
      </div>
      <p className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
        {dayType === "training" ? <Dumbbell className="size-3.5" aria-hidden /> : dayType === "rest" ? <Moon className="size-3.5" aria-hidden /> : null}
        {dayType === "training" ? "Training day target" : dayType === "rest" ? "Rest day target" : "Daily target"} · {fmt(target)} kcal
      </p>
    </section>
  );
}
