"use client";

import { ArrowDown, ArrowUp, Dumbbell, GripVertical, Link2, Link2Off, Plus, Repeat, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { saveRoutine } from "@/app/(app)/workout/routines/actions";
import { StickyActionBar } from "@/components/layout/StickyActionBar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { StatusMessage } from "@/components/ui/status";
import { formatRest } from "@/lib/training/format";
import { DEFAULT_UNITS, type Units } from "@/lib/units";
import type { SetType } from "@/lib/workouts/records";
import { setToText, textToSet, type SetText } from "@/lib/workouts/routineForm";
import { normalizeSupersets, type RoutineExercise } from "@/lib/workouts/routines";
import { distanceColumn, TRACKING_FIELDS, weightColumn, type TrackingType } from "@/lib/workouts/tracking";
import { cn } from "@/lib/utils";
import { ExercisePicker, type PickerExercise } from "../ExercisePicker";
import { ReorderSheet } from "../ReorderSheet";

const REST_CHOICES = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];
const TYPE_OPTIONS: { value: SetType; label: string }[] = [
  { value: "warmup", label: "Warm-up" },
  { value: "normal", label: "Normal" },
  { value: "drop", label: "Drop set" },
  { value: "failure", label: "Failure" },
];

let seq = 0;
/** Stable React keys for rows created on this page. */
const nextKey = () => `k${++seq}`;
const MAX_EXERCISES = 30;

interface EditSet extends SetText {
  key: string;
}
interface EditExercise {
  key: string;
  slug: string;
  restSeconds: number;
  notes: string;
  supersetGroup: number | null;
  sets: EditSet[];
}

/** Create or edit a routine: exercises, sets (with types and optional targets), rest, supersets and notes. */
export function RoutineEditor({
  initial,
  folders,
  library,
  types,
  units = DEFAULT_UNITS,
  defaultFolderId = null,
}: {
  initial: { id: string; name: string; notes: string | null; folderId: string | null; exercises: RoutineExercise[] } | null;
  folders: readonly { id: string; name: string }[];
  library: readonly PickerExercise[];
  /** Tracking type per exercise slug (library and the user's custom exercises). */
  types: Readonly<Record<string, TrackingType>>;
  units?: Units;
  defaultFolderId?: string | null;
}) {
  const router = useRouter();
  const typeOf = (slug: string): TrackingType => types[slug] ?? "weight_reps";
  const nameOf = useMemo(() => {
    const m = new Map(library.map((e) => [e.slug, e.name]));
    return (slug: string) => m.get(slug) ?? slug;
  }, [library]);

  const [name, setName] = useState(initial?.name ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [folderId, setFolderId] = useState<string | null>(initial?.folderId ?? defaultFolderId);
  const [exercises, setExercises] = useState<EditExercise[]>(() =>
    (initial?.exercises ?? []).map((e) => ({
      key: nextKey(),
      slug: e.exerciseSlug,
      restSeconds: e.restSeconds,
      notes: e.notes ?? "",
      supersetGroup: e.supersetGroup,
      sets: e.sets.map((s) => ({ key: nextKey(), ...setToText(typeOf(e.exerciseSlug), s, units) })),
    })),
  );
  const [picker, setPicker] = useState<{ mode: "add" } | { mode: "replace"; key: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [pending, start] = useTransition();

  const groups = normalizeSupersets(exercises.map((e) => e.supersetGroup));
  const letters = new Map<number, string>();
  for (const g of groups) if (g !== null && !letters.has(g)) letters.set(g, String.fromCharCode(64 + g));

  const patch = (key: string, fn: (e: EditExercise) => EditExercise) => setExercises((list) => list.map((e) => (e.key === key ? fn(e) : e)));
  const patchSet = (exKey: string, setKey: string, p: Partial<EditSet>) =>
    patch(exKey, (e) => ({ ...e, sets: e.sets.map((s) => (s.key === setKey ? { ...s, ...p } : s)) }));

  const blankSet = (type: SetType = "normal", reps = ""): EditSet => ({ key: nextKey(), type, weight: "", reps, duration: "", distance: "" });
  const defaultSets = (slug: string): EditSet[] => {
    const t = typeOf(slug);
    if (t === "distance_duration") return [blankSet()];
    const reps = TRACKING_FIELDS[t].reps ? "8-12" : "";
    return [blankSet("normal", reps), blankSet("normal", reps), blankSet("normal", reps)];
  };

  const move = (i: number, d: -1 | 1) =>
    setExercises((list) => {
      const j = i + d;
      if (j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const toggleSuperset = (i: number) =>
    setExercises((list) => {
      const me = list[i];
      const g = groups[i];
      if (g !== null) return list.map((e, k) => (k === i ? { ...e, supersetGroup: null } : e));
      const next = list[i + 1];
      if (!next) return list;
      const group = groups[i + 1] ?? Math.max(0, ...list.map((e) => e.supersetGroup ?? 0)) + 1;
      return list.map((e) => (e.key === me.key || e.key === next.key ? { ...e, supersetGroup: group } : e));
    });

  const pick = (slug: string) => {
    const p = picker;
    setPicker(null);
    router.refresh(); // a custom exercise created in the picker needs its name and type
    if (!p) return;
    if (p.mode === "add") setExercises((list) => [...list, { key: nextKey(), slug, restSeconds: TRACKING_FIELDS[typeOf(slug)].reps ? 90 : 60, notes: "", supersetGroup: null, sets: defaultSets(slug) }]);
    else patch(p.key, (e) => ({ ...e, slug, sets: typeOf(slug) === typeOf(e.slug) ? e.sets : defaultSets(slug) }));
  };
  /** Several picked at once: added in the order tapped (up to 30 in the routine), optionally as one superset. */
  const pickMany = (slugs: readonly string[], asSuperset: boolean) => {
    setPicker(null);
    router.refresh();
    setExercises((list) => {
      const room = slugs.slice(0, Math.max(0, MAX_EXERCISES - list.length));
      const group = asSuperset && room.length > 1 ? Math.max(0, ...list.map((e) => e.supersetGroup ?? 0)) + 1 : null;
      return [
        ...list,
        ...room.map((slug) => ({ key: nextKey(), slug, restSeconds: TRACKING_FIELDS[typeOf(slug)].reps ? 90 : 60, notes: "", supersetGroup: group, sets: defaultSets(slug) })),
      ];
    });
  };

  const save = () => {
    setError(null);
    const out: RoutineExercise[] = [];
    for (const [i, e] of exercises.entries()) {
      const sets: RoutineExercise["sets"] = [];
      let n = 0;
      for (const s of e.sets) {
        const label = s.type === "warmup" ? "W" : String(++n);
        const r = textToSet(typeOf(e.slug), s, units);
        if (!r.ok) return setError(`${nameOf(e.slug)}, set ${label}: ${r.error}`);
        sets.push(r.set);
      }
      out.push({ exerciseSlug: e.slug, supersetGroup: groups[i], restSeconds: e.restSeconds, notes: e.notes.trim() || null, sets });
    }
    start(async () => {
      const r = await saveRoutine({ id: initial?.id ?? null, name, notes: notes.trim() || null, folderId, exercises: out });
      if (!r.ok) return setError(r.error);
      router.push(`/workout/routines/${r.id}`);
      router.refresh();
    });
  };

  const inWorkout = new Set(exercises.map((e) => e.slug));
  // Compact set-table cell (the column head is its visible label).
  const input =
    "h-11 w-full min-w-0 rounded-sm border-0 bg-surface-2 px-1 text-center text-base font-semibold tabular-nums placeholder:font-normal placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <label className="grid gap-1.5 text-sm font-medium">
        Routine name
        <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Push day" className="font-normal" />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm font-medium">
          Folder
          <NativeSelect value={folderId ?? ""} onChange={(e) => setFolderId(e.target.value || null)} className="font-normal">
            <option value="">No folder</option>
            {folders.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Notes <span className="sr-only">(optional)</span>
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} placeholder="Optional" className="font-normal" />
        </label>
      </div>
      <p className="text-[13px] leading-[18px] text-muted-foreground">
        Leave weight and reps empty to get targets from your progress when you start (last time plus a little more). Type reps as 8, or a range like 8-12.
      </p>

      {exercises.length > 1 && (
        <Button variant="ghost" size="sm" className="relative w-fit justify-self-end after:absolute after:inset-x-0 after:-inset-y-1" onClick={() => setReordering(true)}>
          <GripVertical aria-hidden /> Reorder
        </Button>
      )}

      {exercises.length === 0 && <EmptyState icon={Dumbbell}>Add the exercises for this routine.</EmptyState>}

      {exercises.map((e, i) => {
        const t = typeOf(e.slug);
        const f = TRACKING_FIELDS[t];
        const cols = [
          ...(f.weight ? [{ k: "weight" as const, label: weightColumn(t, units), mode: "decimal" as const }] : []),
          ...(f.reps ? [{ k: "reps" as const, label: "Reps", mode: "text" as const }] : []),
          ...(f.distance ? [{ k: "distance" as const, label: distanceColumn(t, units) ?? "", mode: "decimal" as const }] : []),
          ...(f.duration ? [{ k: "duration" as const, label: "Time", mode: "text" as const }] : []),
        ];
        const g = groups[i];
        let n = 0;
        return (
          <section key={e.key} aria-label={nameOf(e.slug)} className={cn("grid gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card", g !== null && "border-l-4 border-l-info-text")}>
            {g !== null && (
              <p className="flex items-center gap-1 text-xs font-semibold text-info-text">
                <Link2 className="size-3.5" aria-hidden /> Superset {letters.get(g)}
              </p>
            )}
            <div className="flex items-start justify-between gap-2">
              <h2 className="min-w-0 self-center text-base font-semibold">{nameOf(e.slug)}</h2>
              <div className="-mr-2 flex shrink-0">
                <IconButton label={`Move ${nameOf(e.slug)} up`} disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp />
                </IconButton>
                <IconButton label={`Move ${nameOf(e.slug)} down`} disabled={i === exercises.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown />
                </IconButton>
                <IconButton label={`Replace ${nameOf(e.slug)}`} onClick={() => setPicker({ mode: "replace", key: e.key })}>
                  <Repeat />
                </IconButton>
                <IconButton label={`Remove ${nameOf(e.slug)}`} onClick={() => setExercises((list) => list.filter((x) => x.key !== e.key))}>
                  <Trash2 />
                </IconButton>
              </div>
            </div>
            <Input
              value={e.notes}
              onChange={(ev) => patch(e.key, (x) => ({ ...x, notes: ev.target.value }))}
              maxLength={300}
              placeholder="Notes for this exercise"
              aria-label={`${nameOf(e.slug)} notes`}
              className="h-10"
            />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <label className="flex items-center gap-2 font-medium">
                Rest
                <NativeSelect
                  value={e.restSeconds}
                  onChange={(ev) => patch(e.key, (x) => ({ ...x, restSeconds: Number(ev.target.value) }))}
                  aria-label={`${nameOf(e.slug)} rest timer`}
                  className="h-10 font-normal tabular-nums"
                  wrapperClassName="w-28"
                >
                  {[...new Set([...REST_CHOICES, e.restSeconds])].sort((a, b) => a - b).map((s) => (
                    <option key={s} value={s}>
                      {s === 0 ? "Off" : formatRest(s)}
                    </option>
                  ))}
                </NativeSelect>
              </label>
              {(g !== null || i < exercises.length - 1) && (
                <Button type="button" variant="ghost" size="sm" className="relative after:absolute after:inset-x-0 after:-inset-y-1" onClick={() => toggleSuperset(i)}>
                  {g !== null ? <Link2Off aria-hidden /> : <Link2 aria-hidden />} {g !== null ? "Remove from superset" : "Superset with next"}
                </Button>
              )}
            </div>
            <div role="group" aria-label={`${nameOf(e.slug)} sets`} className="grid gap-1.5">
              <div className="type-overline grid items-center gap-2 text-muted-foreground" style={{ gridTemplateColumns: `6.5rem repeat(${cols.length}, minmax(0, 1fr)) 2.75rem` }}>
                <span>Set</span>
                {cols.map((c) => (
                  <span key={c.k} className="text-center">
                    {c.label}
                  </span>
                ))}
                <span className="sr-only">Remove</span>
              </div>
              {e.sets.map((s) => {
                const label = s.type === "warmup" ? "W" : String(++n);
                return (
                  <div key={s.key} className="grid items-center gap-2" style={{ gridTemplateColumns: `6.5rem repeat(${cols.length}, minmax(0, 1fr)) 2.75rem` }}>
                    <NativeSelect
                      value={s.type}
                      onChange={(ev) => patchSet(e.key, s.key, { type: ev.target.value as SetType })}
                      aria-label={`${nameOf(e.slug)} set ${label} type`}
                      className="h-11 px-2 pr-7"
                    >
                      {TYPE_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.value === "normal" ? `Set ${label === "W" ? "" : label}`.trim() : o.label}
                        </option>
                      ))}
                    </NativeSelect>
                    {cols.map((c) => (
                      <input
                          key={c.k}
                        value={s[c.k]}
                        inputMode={c.mode}
                        onChange={(ev) => patchSet(e.key, s.key, { [c.k]: ev.target.value })}
                        placeholder="–"
                        aria-label={`${nameOf(e.slug)} set ${label} ${c.k === "weight" ? `weight in ${units.weight}` : c.k}`}
                        className={input}
                      />
                    ))}
                    <IconButton
                      label={`Remove ${nameOf(e.slug)} set ${label}`}
                      disabled={e.sets.length === 1}
                      onClick={() => patch(e.key, (x) => ({ ...x, sets: x.sets.filter((y) => y.key !== s.key) }))}
                    >
                      <X />
                    </IconButton>
                  </div>
                );
              })}
            </div>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              disabled={e.sets.length >= 20}
              onClick={() =>
                patch(e.key, (x) => {
                  const last = x.sets.at(-1);
                  return { ...x, sets: [...x.sets, last ? { ...last, type: last.type === "warmup" ? "normal" : last.type, key: nextKey() } : blankSet()] };
                })
              }
            >
              <Plus aria-hidden /> Add set
            </Button>
          </section>
        );
      })}

      <Button variant="tonal" size="lg" onClick={() => setPicker({ mode: "add" })} disabled={exercises.length >= 30}>
        <Plus aria-hidden /> Add exercise
      </Button>

      {error && (
        <StatusMessage tone="error" role="alert" className="rounded-xl">
          {error}
        </StatusMessage>
      )}
      <StickyActionBar>
        <Button variant="outline" onClick={() => router.back()} disabled={pending}>
          Cancel
        </Button>
        <Button onClick={save} disabled={pending || exercises.length === 0}>
          {pending ? "Saving…" : "Save routine"}
        </Button>
      </StickyActionBar>

      <ReorderSheet
        open={reordering}
        items={exercises.map((e, i) => ({ key: e.key, label: nameOf(e.slug), detail: groups[i] !== null ? `Superset ${letters.get(groups[i]!)}` : undefined }))}
        onClose={() => setReordering(false)}
        onSave={(keys) => {
          setExercises((list) => keys.map((k) => list.find((e) => e.key === k)!).filter(Boolean));
          setReordering(false);
        }}
      />

      <ExercisePicker
        open={picker !== null}
        onClose={() => {
          setPicker(null);
          router.refresh();
        }}
        title={picker?.mode === "replace" ? "Replace exercise" : "Add exercise"}
        exercises={library}
        exclude={inWorkout}
        onPick={pick}
        onPickMany={picker?.mode === "add" ? pickMany : undefined}
        equipmentFilter={picker?.mode === "replace"}
      />
    </div>
  );
}

function IconButton({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <Button type="button" variant="ghost" size="icon-sm" onClick={onClick} disabled={disabled} aria-label={label} className="text-muted-foreground">
      {children}
    </Button>
  );
}
