import { Dumbbell, Moon } from "lucide-react";
import { ProgressRing, type ProgressTone } from "@/components/ui/progress";
import { HeroNumber } from "@/components/ui/stat";
import { cn } from "@/lib/utils";
import { caption, heroSurface } from "./surfaces";

export interface DayRingsProps {
  eaten: number;
  burned: number;
  target: number;
  dayType: "training" | "rest" | null;
  macros: { label: string; value: number; target: number; tone: ProgressTone }[];
}

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");
/** How full a ring is drawn, and whether it counts as over (more than 5% past the target). */
const fill = (value: number, target: number) => ({ value: target > 0 ? value / target : 0, over: target > 0 && value > target * 1.05 });

function SideStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="min-w-0 flex-1 text-center">
      <p className="type-stat max-[379px]:text-[1.375rem]!">{value}</p>
      <p className={caption}>{label}</p>
    </div>
  );
}

/** Calories left as a big ring, eaten and burned beside it, then protein / carbs / fat rings. */
export function DayRings({ eaten, burned, target, dayType, macros }: DayRingsProps) {
  const left = Math.round(target - eaten);
  return (
    <section aria-label="Today's calories and macros" className={cn(heroSurface, "grid gap-5")}>
      <div className="flex items-center justify-between gap-2">
        <SideStat value={fmt(eaten)} label="eaten" />
        <ProgressRing {...fill(eaten, target)} size={168} stroke={14}>
          <HeroNumber value={fmt(Math.abs(left))} label={left < 0 ? "kcal over" : "kcal left"} className={left < 0 ? "text-warning-text" : undefined} />
        </ProgressRing>
        <SideStat value={fmt(burned)} label="burned" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {macros.map((m) => (
          <div key={m.label} className="flex min-w-0 flex-col items-center gap-1">
            <ProgressRing {...fill(m.value, m.target)} size={56} stroke={6} tone={m.tone}>
              <span className="text-xs font-semibold tabular-nums">{m.target > 0 ? Math.round((m.value / m.target) * 100) : 0}%</span>
            </ProgressRing>
            <p className="text-sm font-medium">{m.label}</p>
            <p className={cn(caption, "tabular-nums")}>
              {Math.round(m.value)} / {m.target} g
            </p>
          </div>
        ))}
      </div>
      <p className={cn(caption, "flex items-center justify-center gap-1.5 tabular-nums")}>
        {dayType === "training" ? <Dumbbell className="size-3.5" aria-hidden /> : dayType === "rest" ? <Moon className="size-3.5" aria-hidden /> : null}
        {dayType === "training" ? "Training day target" : dayType === "rest" ? "Rest day target" : "Daily target"} · {fmt(target)} kcal
      </p>
    </section>
  );
}
