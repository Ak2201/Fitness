"use client";

import { Check, Link2, Plus, Search } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { createCustomExercise } from "@/app/(app)/workout/actions";
import { Button } from "@/components/ui/button";
import { chipClasses, chipRowScroll } from "@/components/ui/chip";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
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
          className={cn(
            "flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left transition-colors duration-(--dur-fast) hover:bg-surface-2 focus-visible:outline-offset-[-2px] active:bg-surface-3",
            selected && "bg-brand-soft hover:bg-brand-soft",
          )}
        >
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-muted-foreground uppercase tabular-nums",
              selected && "bg-foreground text-background",
            )}
          >
            {selected ? order + 1 : e.name.charAt(0)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[15px] leading-5 font-medium">{e.name}</span>
            <span className="block truncate text-[13px] leading-[18px] text-muted-foreground capitalize">
              {label(e.primaryMuscle)} · {label(e.equipment)}
              {e.custom && " · yours"}
            </span>
          </span>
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
              {list.length === 0 && recentList.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted-foreground">No exercises match.</li>}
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

  return (
    <form onSubmit={submit} className="grid gap-4">
      <label className="grid gap-1.5 text-sm font-medium">
        Name
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required className="font-normal" />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Main muscle
        <NativeSelect value={primaryMuscle} onChange={(e) => setMuscle(e.target.value)} className="font-normal capitalize">
          {MUSCLES.map((m) => (
            <option key={m} value={m}>
              {label(m)}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Equipment
        <NativeSelect value={equipment} onChange={(e) => setEquipment(e.target.value)} className="font-normal capitalize">
          {EQUIPMENT.map((m) => (
            <option key={m} value={m}>
              {label(m)}
            </option>
          ))}
        </NativeSelect>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        How it&apos;s measured
        <NativeSelect value={trackingType} onChange={(e) => setTrackingType(e.target.value as TrackingType)} className="font-normal">
          {TRACKING_TYPES.map((t) => (
            <option key={t} value={t}>
              {TRACKING_LABELS[t].name} ({TRACKING_LABELS[t].example})
            </option>
          ))}
        </NativeSelect>
      </label>
      <fieldset className="grid gap-1.5">
        <legend className="text-sm font-medium">Type</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["compound", "isolation"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMechanic(m)}
              aria-pressed={mechanic === m}
              className={cn(
                "min-h-11 min-w-0 rounded-lg border px-2 py-1.5 text-sm font-medium transition-colors duration-(--dur-fast) active:scale-[0.98]",
                mechanic === m ? "border-brand bg-brand-soft text-foreground" : "border-border-strong/40 bg-card hover:bg-surface-2",
              )}
            >
              {m === "compound" ? "Compound (many joints)" : "Isolation (one joint)"}
            </button>
          ))}
        </div>
      </fieldset>
      {error && (
        <p role="alert" className="text-sm font-medium text-danger-text">
          {error}
        </p>
      )}
      <div className="flex gap-3">
        <Button type="button" variant="outline" size="lg" className="min-w-0 flex-1" onClick={onCancel}>
          Back
        </Button>
        <Button type="submit" size="lg" className="min-w-0 flex-[2]" disabled={pending}>
          {pending ? "Saving…" : workoutId ? "Create and add" : "Create"}
        </Button>
      </div>
    </form>
  );
}
