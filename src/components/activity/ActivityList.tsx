"use client";

import { Activity, Bike, Dumbbell, Flower2, Footprints, Trash2, Waves, Zap, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteActivity } from "@/app/(app)/activity/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { ListGroup } from "@/components/ui/list";
import { activityDayLabel as dayLabel } from "@/lib/activity/format";
import { ACTIVITY_LABELS, type ActivityType } from "@/lib/activity/met";

/** Decorative icon per activity type; anything else gets the general one. */
const TYPE_ICONS: Record<string, LucideIcon> = { walking: Footprints, running: Footprints, cycling: Bike, swimming: Waves, hiit: Zap, strength: Dumbbell, yoga: Flower2 };

export interface ActivityRow {
  id: string;
  performed_on: string;
  type: string;
  name: string | null;
  duration_min: number;
  intensity: string | null;
  calories: number;
  calories_estimated: boolean;
  source: string;
}

export function ActivityList({ rows }: { rows: ActivityRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (rows.length === 0) return <EmptyState icon={Activity}>No activities in the last 30 days yet.</EmptyState>;

  const days = [...new Set(rows.map((r) => r.performed_on))];
  return (
    <div className="grid gap-4">
      {days.map((day) => (
        <section key={day} className="grid gap-2">
          <h3 className="type-overline px-1 text-muted-foreground">{dayLabel(day)}</h3>
          <ListGroup>
            {rows
              .filter((r) => r.performed_on === day)
              .map((r) => {
                const Icon = TYPE_ICONS[r.type] ?? Activity;
                return (
                  <li key={r.id} className="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4">
                    <IconTile>
                      <Icon />
                    </IconTile>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] leading-5 font-medium">{r.name ?? ACTIVITY_LABELS[r.type as ActivityType] ?? r.type}</p>
                      <p className="flex flex-wrap items-center gap-1.5 text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                        {Math.round(r.duration_min)} min{r.intensity && ` · ${r.intensity}`}
                        <Badge variant="secondary">{r.source === "manual" ? "Manual" : "Apple Health"}</Badge>
                      </p>
                    </div>
                    <p className="shrink-0 text-right tabular-nums">
                      <span className="text-sm font-semibold">{Math.round(r.calories)} kcal</span>
                      {r.calories_estimated && <span className="block text-[13px] leading-[18px] text-muted-foreground">estimate</span>}
                    </p>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-muted-foreground"
                      disabled={pending}
                      aria-label={`Delete ${r.name ?? r.type} on ${dayLabel(day)}`}
                      onClick={() =>
                        start(async () => {
                          const res = await deleteActivity({ id: r.id });
                          if (res.ok) router.refresh();
                        })
                      }
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </li>
                );
              })}
          </ListGroup>
        </section>
      ))}
    </div>
  );
}
