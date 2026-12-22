import { Award, Calendar, Camera, Droplet, Dumbbell, Lock, Medal, Target, Timer, Trophy, Utensils, Weight, type LucideIcon } from "lucide-react";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { ListGroup } from "@/components/ui/list";
import { ProgressBar } from "@/components/ui/progress";
import type { Achievement, AchievementIcon } from "@/lib/progress/achievements";
import { formatNumber, formatVolume, kgToUnit, type WeightUnit } from "@/lib/units";

const ICONS: Record<AchievementIcon, LucideIcon> = {
  dumbbell: Dumbbell,
  trophy: Trophy,
  medal: Medal,
  utensils: Utensils,
  calendar: Calendar,
  weight: Weight,
  timer: Timer,
  droplet: Droplet,
  camera: Camera,
  target: Target,
};

const fmtDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** "3 of 10", "1,234 of 100,000 kg", "1.5 of 3 lb". */
export function progressText(p: NonNullable<Achievement["progress"]>, unit: WeightUnit): string {
  switch (p.unit) {
    case "kg":
      return `${formatVolume(p.current, unit)} of ${formatVolume(p.target, unit)}`;
    case "bodyKg":
      return `${formatNumber(kgToUnit(p.current, unit), 1)} of ${formatNumber(kgToUnit(p.target, unit), 1)} ${unit}`;
    case "days":
      return `${p.current} of ${p.target} days`;
    case "weeks":
      return `${p.current} of ${p.target} weeks`;
    default:
      return `${p.current} of ${p.target}`;
  }
}

/** A volume badge's title in the user's unit, e.g. "100,000 kg lifted". */
function titleFor(a: Achievement, unit: WeightUnit): string {
  if (a.id === "volume-100k") return `${formatVolume(100_000, unit)} lifted`;
  if (a.id === "volume-1m") return `${formatVolume(1_000_000, unit)} lifted`;
  return a.title;
}

/** Earned badges (newest first) with dates, then locked ones with progress bars. */
export function AchievementList({ items, unit }: { items: Achievement[]; unit: WeightUnit }) {
  const earned = items.filter((a) => a.earnedOn).sort((a, b) => b.earnedOn!.localeCompare(a.earnedOn!));
  const locked = items.filter((a) => !a.earnedOn);
  return (
    <div className="grid gap-6">
      <section aria-labelledby="earned-h" className="grid gap-3">
        <div className="grid gap-2">
          <h2 id="earned-h" className="flex items-center gap-2 text-base font-semibold">
            <Award className="size-4 shrink-0 text-brand-text" aria-hidden /> Earned{" "}
            <span className="font-normal text-muted-foreground tabular-nums">
              ({earned.length} of {items.length})
            </span>
          </h2>
          {/* Decorative: the heading already says "N of M". */}
          <ProgressBar value={items.length > 0 ? earned.length / items.length : 0} decorative className="bg-surface-3" />
        </div>
        {earned.length === 0 ? (
          <EmptyState icon={Award}>No badges yet. Your first one is just a workout or a logged meal away.</EmptyState>
        ) : (
          <ul className="grid grid-cols-2 gap-3">
            {earned.map((a) => {
              const Icon = ICONS[a.icon];
              return (
                <li key={a.id} className="grid min-w-0 content-start gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card">
                  <IconTile size="lg" solid>
                    <Icon />
                  </IconTile>
                  <div className="grid min-w-0 gap-0.5">
                    <p className="text-[15px] leading-5 font-medium">{titleFor(a, unit)}</p>
                    <p className="text-[13px] leading-[18px] text-muted-foreground">{a.description}</p>
                    <p className="text-[13px] leading-[18px] font-medium text-brand-text tabular-nums">Earned {fmtDate(a.earnedOn!)}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {locked.length > 0 && (
        <section aria-labelledby="locked-h" className="grid gap-3">
          <SectionHeader id="locked-h" icon={Lock} title="Up next" />
          <ListGroup>
            {locked.map((a) => {
              const Icon = ICONS[a.icon];
              const p = a.progress;
              const pct = p && p.target > 0 ? Math.min(100, Math.round((p.current / p.target) * 100)) : 0;
              const title = titleFor(a, unit);
              return (
                <li key={a.id} className="flex items-center gap-3 px-4 py-3">
                  <IconTile size="lg">
                    <Icon />
                  </IconTile>
                  <div className="grid min-w-0 flex-1 gap-1">
                    <p className="text-[15px] leading-5 font-medium">{title}</p>
                    <p className="text-[13px] leading-[18px] text-muted-foreground">{a.description}</p>
                    {p && (
                      <>
                        <div
                          role="progressbar"
                          aria-label={`${title} progress`}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={pct}
                          aria-valuetext={progressText(p, unit)}
                          className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2"
                        >
                          <div className="animate-bar h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
                        </div>
                        <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">{progressText(p, unit)}</p>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ListGroup>
        </section>
      )}
    </div>
  );
}
