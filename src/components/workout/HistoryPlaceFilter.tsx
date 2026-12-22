"use client";

import { useRef, useState, type ReactNode } from "react";
import { loadWorkoutsAtPlace } from "@/app/(app)/workout/history/placeActions";
import { Button } from "@/components/ui/button";
import { Chip, chipRowScroll } from "@/components/ui/chip";
import type { Units } from "@/lib/units";
import { historyDayLabel } from "@/lib/workouts/placeHistory";
import type { HistoryItem } from "@/lib/workouts/queries";
import { HistoryList } from "./HistoryList";

type PlaceList = { items: HistoryItem[]; hasMore: boolean; loading: boolean; error: string | null };
const EMPTY: PlaceList = { items: [], hasMore: false, loading: false, error: null };
const workouts = (n: number) => `${n} ${n === 1 ? "workout" : "workouts"}`;

/**
 * History with a "Where" filter. "All places" (the default) is the month on screen; choosing a place lists every
 * workout there across all history, newest first, 30 at a time ("Show more"). Places come from all the user's workouts.
 * The place goes to the server in a server action's body (never the app's page URL or our logs; the Supabase query itself filters on it).
 */
export function HistoryPlaceFilter({
  items,
  places,
  units,
  empty = null,
}: {
  /** The month's workouts. */
  items: readonly HistoryItem[];
  /** Every distinct place on the user's workouts, newest first. */
  places: readonly string[];
  units: Units;
  /** Shown instead of the month's list when the month has no workouts. */
  empty?: ReactNode;
}) {
  const [place, setPlace] = useState<string | null>(null);
  const [list, setList] = useState<PlaceList>(EMPTY);
  // Each request gets a number; answers to older requests (a place changed meanwhile) are dropped.
  const request = useRef(0);

  async function load(p: string, offset: number) {
    const id = ++request.current;
    setList((l) => ({ ...l, loading: true, error: null }));
    const res = await loadWorkoutsAtPlace({ place: p, offset }).catch(() => ({ ok: false as const, error: "Couldn't load those workouts. Please try again." }));
    if (id !== request.current) return;
    setList((l) =>
      res.ok
        ? { items: [...(offset ? l.items : []), ...res.items], hasMore: res.hasMore, loading: false, error: null }
        : { ...l, loading: false, error: res.error },
    );
  }

  function choose(p: string | null) {
    request.current++;
    setList(EMPTY);
    if (p === null || p === place) return setPlace(null);
    setPlace(p);
    void load(p, 0);
  }

  const monthList = items.length > 0 ? <HistoryList items={items} units={units} /> : empty;
  if (places.length === 0) return monthList;

  let status = "";
  if (place)
    status =
      list.loading && list.items.length === 0
        ? `Loading workouts at ${place}`
        : list.error
          ? ""
          : list.hasMore
            ? `Showing the latest ${workouts(list.items.length)} at ${place}`
            : `${workouts(list.items.length)} at ${place}`;

  return (
    <div className="grid gap-2">
      <div className={chipRowScroll} role="group" aria-label="Filter by place">
        <Chip selected={place === null} onClick={() => choose(null)}>
          All places
        </Chip>
        {places.map((p) => (
          <Chip key={p} selected={place === p} onClick={() => choose(p)} className="max-w-[16rem]">
            <span className="truncate">{p}</span>
          </Chip>
        ))}
      </div>
      <p className="sr-only" role="status">
        {status}
      </p>
      {place === null ? (
        monthList
      ) : (
        <>
          <p className="text-[13px] leading-[18px] text-muted-foreground">All workouts here, newest first</p>
          {list.items.length > 0 && <HistoryList items={list.items} units={units} dayLabel={historyDayLabel} />}
          {!list.loading && !list.error && list.items.length === 0 && (
            <p className="py-6 text-center text-sm text-muted-foreground">No finished workouts at this place.</p>
          )}
          {list.error && (
            <div className="flex items-center justify-between gap-3 py-2" role="alert">
              <span className="text-sm text-danger-text">{list.error}</span>
              <Button variant="outline" size="sm" onClick={() => void load(place, list.items.length)}>
                Try again
              </Button>
            </div>
          )}
          {list.loading && list.items.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>}
          {list.hasMore && !list.error && (
            <Button variant="outline" className="w-full" disabled={list.loading} onClick={() => void load(place, list.items.length)}>
              {list.loading ? "Loading…" : "Show more"}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
