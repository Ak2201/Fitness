"use client";

import { Check, Link2, Plus, Search } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { createCustomExercise } from "@/app/(app)/workout/actions";
import { Button } from "@/components/ui/button";
import { EQUIPMENT, MUSCLES } from "@/lib/training/library";
import { TRACKING_LABELS, TRACKING_TYPES, type TrackingType } from "@/lib/workouts/tracking";
import { cn } from "@/lib/utils";
import { Sheet } from "./Sheet";

export interface PickerExercise {
  slug: string;
  name: string;
  primaryMuscle: string;
  equipment: string;
  custom?: boolean;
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
}) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<string | null>(null);
  const [equipment, setEquipment] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);

  const muscles = useMemo(() => MUSCLES.filter((m) => exercises.some((e) => e.primaryMuscle === m)), [exercises]);
  const kit = useMemo(() => EQUIPMENT.filter((m) => exercises.some((e) => e.equipment === m)), [exercises]);
  const needle = q.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      exercises
        .filter((e) => !exclude.has(e.slug))
        .filter((e) => !muscle || e.primaryMuscle === muscle)
        .filter((e) => !equipment || e.equipment === equipment)
        .filter((e) => !needle || e.name.toLowerCase().includes(needle) || label(e.equipment).includes(needle) || label(e.primaryMuscle).includes(needle)),
    [exercises, exclude, muscle, equipment, needle],
  );
  const recentList = useMemo(() => {
    if (needle) return [];
    const bySlug = new Map(filtered.map((e) => [e.slug, e]));
    return recent.flatMap((slug) => bySlug.get(slug) ?? []).slice(0, 8);
  }, [filtered, recent, needle]);
  const list = useMemo(() => {
    const shown = new Set(recentList.map((e) => e.slug));
    return filtered.filter((e) => !shown.has(e.slug)).slice(0, 80);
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
          onClick={() => tap(e.slug)}
          aria-pressed={onPickMany ? selected : undefined}
          className={cn("flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-muted active:scale-[0.99]", selected && "bg-primary/10")}
        >
          <span
            className={cn(
              "grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-semibold uppercase",
              selected && "bg-primary text-primary-foreground",
            )}
          >
            {selected ? order + 1 : e.name.charAt(0)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium">{e.name}</span>
            <span className="block text-xs text-muted-foreground capitalize">
              {label(e.primaryMuscle)} · {label(e.equipment)}
              {e.custom && " · yours"}
            </span>
          </span>
          {selected ? <Check className="size-4 text-primary" aria-hidden /> : <Plus className="size-4 text-muted-foreground" aria-hidden />}
        </button>
      </li>
    );
  };
  const chip = (on: boolean) => cn("h-8 shrink-0 rounded-full border px-3 text-sm capitalize", on && "border-primary bg-primary text-primary-foreground");

  return (
    <Sheet open={open} onClose={close} title={title}>
      {creating ? (
        <CustomExerciseForm
          initialName={q}
          workoutId={workoutId}
          onDone={(slug) => {
            setCreating(false);
            if (!workoutId) onPick(slug);
            else close();
          }}
          onCancel={() => setCreating(false)}
        />
      ) : (
        <>
          <label className="relative">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search exercises"
              aria-label="Search exercises"
              className="h-11 w-full rounded-xl border bg-background pr-3 pl-9 text-base"
            />
          </label>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter by muscle">
            {[null, ...muscles].map((m) => (
              <button key={m ?? "all"} type="button" onClick={() => setMuscle(m)} aria-pressed={muscle === m} className={chip(muscle === m)}>
                {m ? label(m) : "All muscles"}
              </button>
            ))}
          </div>
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="group" aria-label="Filter by equipment">
            {[null, ...kit].map((m) => (
              <button key={m ?? "all"} type="button" onClick={() => setEquipment(m)} aria-pressed={equipment === m} className={chip(equipment === m)}>
                {m ? label(m) : "All equipment"}
              </button>
            ))}
          </div>
          <div className="-mx-2 max-h-[45dvh] overflow-y-auto">
            {recentList.length > 0 && (
              <>
                <h3 className="px-2 pt-1 pb-0.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">Recent</h3>
                <ul className="grid">{recentList.map(row)}</ul>
                <h3 className="px-2 pt-2 pb-0.5 text-xs font-medium tracking-wide text-muted-foreground uppercase">All exercises</h3>
              </>
            )}
            <ul className="grid">
              {list.map(row)}
              {list.length === 0 && recentList.length === 0 && <li className="px-2 py-4 text-sm text-muted-foreground">No exercises match.</li>}
            </ul>
          </div>
          {onPickMany && chosen.length > 0 ? (
            <div className="flex gap-2">
              <Button type="button" className="h-11 flex-[2]" onClick={() => commit(false)}>
                Add {chosen.length} {chosen.length === 1 ? "exercise" : "exercises"}
              </Button>
              {chosen.length > 1 && (
                <Button type="button" variant="outline" className="h-11 flex-1" onClick={() => commit(true)}>
                  <Link2 aria-hidden /> Superset
                </Button>
              )}
            </div>
          ) : (
            <Button type="button" variant="outline" className="h-11" onClick={() => setCreating(true)}>
              <Plus aria-hidden /> Create a custom exercise
            </Button>
          )}
        </>
      )}
    </Sheet>
  );
}

function CustomExerciseForm({
  initialName,
  workoutId,
  onDone,
  onCancel,
}: {
  initialName: string;
  workoutId?: string;
  onDone: (slug: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [primaryMuscle, setMuscle] = useState<string>("chest");
  const [equipment, setEquipment] = useState<string>("dumbbell");
  const [mechanic, setMechanic] = useState<"compound" | "isolation">("isolation");
  const [trackingType, setTrackingType] = useState<TrackingType>("weight_reps");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await createCustomExercise({ name, primaryMuscle, equipment, mechanic, trackingType, workoutId });
      if (r.ok && r.id) onDone(r.id);
      else if (!r.ok) setError(r.error);
    });
  };
  const select = "h-11 w-full rounded-xl border bg-background px-3 text-base capitalize";

  return (
    <form onSubmit={submit} className="grid gap-3">
      <label className="grid gap-1.5 text-sm font-medium">
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required className="h-11 rounded-xl border bg-background px-3 text-base font-normal" />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Main muscle
        <select value={primaryMuscle} onChange={(e) => setMuscle(e.target.value)} className={select}>
          {MUSCLES.map((m) => (
            <option key={m} value={m}>
              {label(m)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Equipment
        <select value={equipment} onChange={(e) => setEquipment(e.target.value)} className={select}>
          {EQUIPMENT.map((m) => (
            <option key={m} value={m}>
              {label(m)}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        How it&apos;s measured
        <select value={trackingType} onChange={(e) => setTrackingType(e.target.value as TrackingType)} className={select.replace(" capitalize", "")}>
          {TRACKING_TYPES.map((t) => (
            <option key={t} value={t}>
              {TRACKING_LABELS[t].name} ({TRACKING_LABELS[t].example})
            </option>
          ))}
        </select>
      </label>
      <fieldset className="grid gap-1.5">
        <legend className="text-sm font-medium">Type</legend>
        <div className="flex gap-2">
          {(["compound", "isolation"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMechanic(m)}
              aria-pressed={mechanic === m}
              className={cn("h-10 flex-1 rounded-lg border text-sm capitalize", mechanic === m && "border-primary bg-primary text-primary-foreground")}
            >
              {m === "compound" ? "Compound (many joints)" : "Isolation (one joint)"}
            </button>
          ))}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="h-11 flex-1" onClick={onCancel}>
          Back
        </Button>
        <Button type="submit" className="h-11 flex-[2]" disabled={pending}>
          {pending ? "Saving…" : workoutId ? "Create and add" : "Create"}
        </Button>
      </div>
    </form>
  );
}
