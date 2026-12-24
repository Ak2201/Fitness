"use client";

import { Check, Link2, Plus, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { chipClasses, chipRowScroll } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { exerciseFacets, filterExercises } from "@/lib/workouts/exerciseFilter";
import { cn } from "@/lib/utils";
// Phase 16: demo thumbnails.
import { ExerciseDemoThumb } from "@/components/exercise-demo/ExerciseDemo";
import { demoForExercise } from "@/lib/exercises/demo/mapping";
import { CustomExerciseForm } from "./CustomExerciseForm";
import { Sheet } from "./Sheet";

export interface PickerExercise {
  slug: string;
  name: string;
  primaryMuscle: string;
  equipment: string;
  custom?: boolean;
  /** Archived custom exercises are listed only so existing rows keep their names; the picker never offers them. */
  archived?: boolean;
  /** On the user's avoid list (More → Workout settings): still selectable, marked with a badge. */
  avoided?: boolean;
  /** Needs equipment you don't have (Phase 19, markUnavailable); hidden by "Only what I have" in the replace picker. */
  unavailable?: boolean;
  /** Custom exercises: movement pattern and tracking type pick the drawn demo; imageUrl is the user's own picture (10-minute link). */
  pattern?: string | null;
  trackingType?: string | null;
  imageUrl?: string | null;
}

const label = (s: string) => s.replace(/_/g, " ");

/**
 * Search the library (and your own exercises) to add or swap one; or create a custom exercise.
 * Filter by muscle and equipment; with nothing typed, the exercises you did recently come first.
 * With `onPickMany`, tapping selects (several at once) and they're added together, or as a superset.
 */
export function ExercisePicker({
  open,
  onClose,
  title,
  exercises,
  exclude,
  onPick,
  onPickMany,
  recent = [],
  workoutId,
  equipmentFilter = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  exercises: readonly PickerExercise[];
  exclude: ReadonlySet<string>;
  onPick: (slug: string) => void;
  /** Multi-select: called with the chosen exercises in the order they were tapped. */
  onPickMany?: (slugs: string[], asSuperset: boolean) => void;
  /** Recently logged exercise slugs, most recent first. */
  recent?: readonly string[];
  /** When set, a newly created custom exercise is added to this workout directly. */
  workoutId?: string;
  /** Replace mode (Phase 19): an "Only what I have" chip, on by default, hides exercises marked unavailable. */
  equipmentFilter?: boolean;
}) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [ownedOnly, setOwnedOnly] = useState(true);
  const canFilterKit = equipmentFilter && exercises.some((e) => e.unavailable);
  const hideUnavailable = canFilterKit && ownedOnly;

  const { muscles, equipment: kit } = useMemo(() => exerciseFacets(exercises), [exercises]);
  const needle = q.trim().toLowerCase();
  const filtered = useMemo(() => {
    const list = filterExercises(exercises, { query: q, muscle, equipment, exclude });
    return hideUnavailable ? list.filter((e) => !e.unavailable) : list;
  }, [exercises, exclude, muscle, equipment, q, hideUnavailable]);
  const recentList = useMemo(() => {
    if (needle) return [];
    const bySlug = new Map(filtered.map((e) => [e.slug, e]));
    return recent.flatMap((slug) => bySlug.get(slug) ?? []).slice(0, 8);
  }, [filtered, recent, needle]);
  const list = useMemo(() => {
    const shown = new Set(recentList.map((e) => e.slug));
    return filtered.filter((e) => !shown.has(e.slug));
  }, [filtered, recentList]);

  const close = () => {
    setChosen([]);
    onClose();
  };
  const tap = (slug: string) => {
    if (!onPickMany) return onPick(slug);
    setChosen((c) => (c.includes(slug) ? c.filter((x) => x !== slug) : [...c, slug]));
  };
  const commit = (asSuperset: boolean) => {
    const picked = chosen;
    setChosen([]);
    onPickMany?.(picked, asSuperset);
  };

  const row = (e: PickerExercise) => {
    const order = chosen.indexOf(e.slug);
    const selected = order >= 0;
    return (
      <li key={e.slug}>
        <button
          type="button"
          data-demo-host
          onClick={() => tap(e.slug)}
          aria-pressed={onPickMany ? selected : undefined}
          className={cn(
            "flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:outline-offset-[-2px] active:bg-surface-3",
            selected && "bg-brand-soft hover:bg-brand-soft",
          )}
        >
          {/* Phase 16: demo thumbnail (decorative); the letter stays for screen readers, the order number shows when chosen. */}
          <span className="relative size-10 shrink-0">
            <ExerciseDemoThumb spec={demoForExercise(e)} imageUrl={e.imageUrl} className="size-10" />
            {selected ? (
              <span className="absolute inset-0 grid place-items-center rounded-lg bg-foreground text-xs font-semibold text-background tabular-nums">{order + 1}</span>
            ) : (
              <span className="sr-only">{e.name.charAt(0)}</span>
            )}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] leading-5 font-medium">{e.name}</span>
            <span className="block truncate text-[13px] leading-[18px] text-muted-foreground capitalize">
              {label(e.primaryMuscle)} · {label(e.equipment)}
              {e.custom && " · yours"}
            </span>
          </span>
          {canFilterKit && e.unavailable && (
            <Badge variant="outline" className="shrink-0">
              Needs equipment
            </Badge>
          )}
          {e.avoided && (
            <Badge variant="warning" className="shrink-0">
              Avoided
            </Badge>
          )}
          <span
            aria-hidden
            className={cn(
              "grid size-6 shrink-0 place-items-center rounded-full border transition-colors duration-(--dur-fast)",
              selected ? "border-transparent bg-brand text-brand-foreground" : "border-border-strong/50 text-muted-foreground",
            )}
          >
            {selected ? <Check className="size-3.5" strokeWidth={3} /> : <Plus className="size-3.5" />}
          </span>
        </button>
      </li>
    );
  };
  const chip = (on: boolean) => cn(chipClasses({ selected: on }), "capitalize");

  return (
    <Sheet open={open} onClose={close} title={title}>
      {creating ? (
        <CustomExerciseForm
          mode={{
            kind: "create",
            initialName: q,
            workoutId,
            onDone: (slug) => {
              setCreating(false);
              if (!workoutId) onPick(slug);
              else close();
            },
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <>
          <label className="relative block">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 z-10 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search exercises"
              aria-label="Search exercises"
              className="pl-10"
            />
          </label>
          <div className={cn(chipRowScroll, "-my-1.5")} role="group" aria-label="Filter by muscle">
            {[null, ...muscles].map((m) => (
              <button key={m ?? "all"} type="button" onClick={() => setMuscle(m)} aria-pressed={muscle === m} className={chip(muscle === m)}>
                {m ? label(m) : "All muscles"}
              </button>
            ))}
          </div>
          <div className={cn(chipRowScroll, "-my-1.5")} role="group" aria-label="Filter by equipment">
            {canFilterKit && (
              <button type="button" onClick={() => setOwnedOnly((v) => !v)} aria-pressed={ownedOnly} className={chipClasses({ selected: ownedOnly })}>
                Only what I have
              </button>
            )}
            {[null, ...kit].map((m) => (
              <button key={m ?? "all"} type="button" onClick={() => setEquipment(m)} aria-pressed={equipment === m} className={chip(equipment === m)}>
                {m ? label(m) : "All equipment"}
              </button>
            ))}
          </div>
          <div className="-mx-4 max-h-[45dvh] overflow-y-auto">
            {recentList.length > 0 && (
              <>
                <h3 className="type-overline px-4 pt-1 pb-1 text-muted-foreground">Recent</h3>
                <ul className="grid divide-y divide-border/70">{recentList.map(row)}</ul>
                <h3 className="type-overline px-4 pt-3 pb-1 text-muted-foreground">All exercises</h3>
              </>
            )}
            <ul className="grid divide-y divide-border/70">
              {list.map(row)}
              {list.length === 0 && recentList.length === 0 && (
                <li className="grid justify-items-center gap-2 px-4 py-6 text-center text-sm text-muted-foreground">
                  No exercises match.
                  {hideUnavailable && (
                    <Button type="button" variant="outline" size="sm" onClick={() => setOwnedOnly(false)}>
                      Show all equipment
                    </Button>
                  )}
                </li>
              )}
            </ul>
          </div>
          {onPickMany && chosen.length > 0 ? (
            <div className="sticky bottom-0 -mx-4 -mb-4 flex gap-3 border-t border-border/70 bg-card px-4 pt-3 pb-4">
              <Button type="button" size="lg" className="min-w-0 flex-[2]" onClick={() => commit(false)}>
                Add {chosen.length} {chosen.length === 1 ? "exercise" : "exercises"}
              </Button>
              {chosen.length > 1 && (
                <Button type="button" variant="outline" size="lg" className="min-w-0 flex-1" onClick={() => commit(true)}>
                  <Link2 aria-hidden /> Superset
                </Button>
              )}
            </div>
          ) : (
            <Button type="button" variant="outline" onClick={() => setCreating(true)}>
              <Plus aria-hidden /> Create a custom exercise
            </Button>
          )}
        </>
      )}
    </Sheet>
  );
}
