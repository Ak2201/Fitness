"use client";

import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteActivity } from "@/app/(app)/activity/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ACTIVITY_LABELS, type ActivityType } from "@/lib/activity/met";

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

const dayLabel = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

export function ActivityList({ rows }: { rows: ActivityRow[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  if (rows.length === 0) return <p className="text-sm text-muted-foreground">No activities in the last 30 days yet.</p>;

  const days = [...new Set(rows.map((r) => r.performed_on))];
  return (
    <div className="grid gap-3">
      {days.map((day) => (
        <section key={day} className="overflow-hidden rounded-xl border bg-card">
          <h3 className="border-b px-4 py-2 text-sm font-medium">{dayLabel(day)}</h3>
          <ul className="divide-y">
            {rows
              .filter((r) => r.performed_on === day)
              .map((r) => (
                <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{r.name ?? ACTIVITY_LABELS[r.type as ActivityType] ?? r.type}</p>
                    <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
                      {Math.round(r.duration_min)} min{r.intensity && ` · ${r.intensity}`}
                      <Badge variant="secondary">{r.source === "manual" ? "Manual" : "Apple Health"}</Badge>
                    </p>
                  </div>
                  <p className="shrink-0 text-right tabular-nums">
                    <span className="font-medium">{Math.round(r.calories)} kcal</span>
                    {r.calories_estimated && <span className="block text-xs text-muted-foreground">estimate</span>}
                  </p>
                  <Button
                    variant="ghost"
                    size="icon-sm"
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
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
