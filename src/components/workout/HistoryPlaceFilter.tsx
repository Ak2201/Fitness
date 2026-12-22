"use client";

import { useState } from "react";
import { Chip, chipRowScroll } from "@/components/ui/chip";
import type { Units } from "@/lib/units";
import { filterByPlace, recentPlaces } from "@/lib/workouts/places";
import type { HistoryItem } from "@/lib/workouts/queries";
import { HistoryList } from "./HistoryList";

/**
 * The month's workouts with a "Where" filter (Phase 16). Filtering happens here in the browser, so place names never
 * go into URLs or server logs. With no tagged workouts it is just the list.
 */
export function HistoryPlaceFilter({ items, units }: { items: readonly HistoryItem[]; units: Units }) {
  const [place, setPlace] = useState<string | null>(null);
  const places = recentPlaces(items, 50);
  if (places.length === 0) return <HistoryList items={items} units={units} />;
  const shown = filterByPlace(items, place);
  return (
    <div className="grid gap-2">
      <div className={chipRowScroll} role="group" aria-label="Filter by place">
        <Chip selected={place === null} onClick={() => setPlace(null)}>
          All places
        </Chip>
        {places.map((p) => (
          <Chip key={p} selected={place === p} onClick={() => setPlace(place === p ? null : p)} className="max-w-[16rem]">
            <span className="truncate">{p}</span>
          </Chip>
        ))}
      </div>
      <p className="sr-only" role="status">
        {place ? `${shown.length} ${shown.length === 1 ? "workout" : "workouts"} at ${place}` : ""}
      </p>
      <HistoryList items={shown} units={units} />
    </div>
  );
}
