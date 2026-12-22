"use client";

import Link from "next/link";
import { useState } from "react";
import { Segmented } from "@/components/ui/segmented";
import { formatVolume, type WeightUnit } from "@/lib/units";
import type { TopExercise } from "@/lib/workouts/stats";
import { cn } from "@/lib/utils";
import { cardSurface } from "../StatCell";

type By = "sets" | "volume";

/** The exercises trained most in the period, by working sets or by volume. */
export function MostTrained({ bySets, byVolume, unit }: { bySets: TopExercise[]; byVolume: TopExercise[]; unit: WeightUnit }) {
  const [by, setBy] = useState<By>("sets");
  const list = by === "sets" ? bySets : byVolume;
  return (
    <div className="grid gap-3">
      <Segmented<By>
        label="Rank exercises by"
        value={by}
        onChange={setBy}
        options={[
          { value: "sets", label: "By sets" },
          { value: "volume", label: "By volume" },
        ]}
      />
      {list.length === 0 ? (
        <p className="text-sm text-muted-foreground">{by === "volume" ? "No weighted sets in this period." : "No working sets in this period."}</p>
      ) : (
        <ol className={cn(cardSurface, "divide-y divide-border/70 overflow-hidden text-sm")} aria-label={by === "sets" ? "Most trained exercises by sets" : "Most trained exercises by volume"}>
          {list.map((t, i) => (
            <li key={t.slug}>
              <Link
                href={`/workout/exercises/${t.slug}`}
                className="flex min-h-12 items-center gap-3 px-4 py-2.5 transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:outline-offset-[-2px] active:bg-surface-3"
              >
                <span className="w-4 shrink-0 text-muted-foreground tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 text-[15px] leading-5 font-medium">{t.name}</span>
                <span className="shrink-0 text-right text-[13px] text-muted-foreground tabular-nums">
                  {by === "sets" ? `${t.sets} ${t.sets === 1 ? "set" : "sets"}` : formatVolume(t.volumeKg, unit)}
                  <span className="block">
                    {t.workouts} {t.workouts === 1 ? "workout" : "workouts"}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
