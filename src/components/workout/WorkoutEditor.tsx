"use client";

import { Dumbbell, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { reorderExercises, replaceExercise } from "@/app/(app)/workout/actions";
import { updateWorkoutDetails } from "@/app/(app)/workout/history/actions";
import { PageHeader } from "@/components/layout/PageHeader";
import { StickyActionBar } from "@/components/layout/StickyActionBar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DEFAULT_UNITS, formatVolume, type Units } from "@/lib/units";
import { formatElapsed, liveStats, type LoggerExercise } from "@/lib/workouts/viewModel";
import { cn } from "@/lib/utils";
import { DeleteWorkout } from "./DeleteWorkout";
import { ExerciseActions, type ExerciseMenuView } from "./ExerciseActions";
import { ExerciseCard, type LoggedSet } from "./ExerciseCard";
import { ExercisePicker, type PickerExercise } from "./ExercisePicker";
import { PlaceField } from "./PlaceField";
import { ReorderSheet } from "./ReorderSheet";
import { addExercisesToWorkout } from "./addExercises";

/** The finished workout's details as the user sees them (local date and time, whole minutes). */
export interface EditDetails {
  name: string;
  notes: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  /** The user's local today: the latest date that can be chosen. */
  today: string;
  /** Where you trained (Phase 16); "" when not tagged. */
  place?: string;
  /** Places you tagged recently, newest first. */
  recentPlaces?: readonly string[];
}

interface EditorProps {
  workoutId: string;
  details: EditDetails;
  exercises: LoggerExercise[];
  library?: readonly PickerExercise[];
  units?: Units;
}

const noRest = () => {};
const INPUT = "font-normal";

/**
 * Edit mode for a finished workout. It reuses the live logger's exercise cards and menus, but there's
 * no clock, rest timer or offline queue: sets and exercise changes save straight to the server, and
 * Save stores changed rows plus the title, notes, date, start time and duration, then shows the summary.
 */
export function WorkoutEditor({ workoutId, details, exercises, library = [], units = DEFAULT_UNITS }: EditorProps) {
  const router = useRouter();
  const [name, setName] = useState(details.name);
  const [notes, setNotes] = useState(details.notes);
  const [place, setPlace] = useState(details.place ?? "");
  const [date, setDate] = useState(details.date);
  const [startTime, setStartTime] = useState(details.startTime);
  const [hours, setHours] = useState(String(Math.floor(details.durationMinutes / 60)));
  const [minutes, setMinutes] = useState(String(details.durationMinutes % 60));
  const [logged, setLogged] = useState<Record<string, LoggedSet[]>>({});
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [menuView, setMenuView] = useState<ExerciseMenuView>("menu");
  const [picker, setPicker] = useState<{ mode: "add" } | { mode: "replace"; id: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reordering, setReordering] = useState(false);
  const [reorderError, setReorderError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();

  const flushers = useRef(new Map<string, () => Promise<boolean>>());
  const registerFlush = useCallback((slug: string, fn: (() => Promise<boolean>) | null) => {
    if (fn) flushers.current.set(slug, fn);
    else flushers.current.delete(slug);
  }, []);
  const onSetsChange = useCallback((slug: string, sets: LoggedSet[]) => setLogged((l) => ({ ...l, [slug]: sets })), []);
  const stats = liveStats(Object.values(logged).flat());

  const h = Number(hours || 0);
  const m = Number(minutes || 0);
  const durationMinutes = Number.isFinite(h) && Number.isFinite(m) ? Math.round(h * 60 + m) : NaN;

  const groups = useMemo(() => {
    const letters = new Map<number, string>();
    for (const e of exercises) if (e.supersetGroup !== null && !letters.has(e.supersetGroup)) letters.set(e.supersetGroup, String.fromCharCode(65 + letters.size));
    return letters;
  }, [exercises]);
  const inWorkout = useMemo(() => new Set(exercises.map((e) => e.slug)), [exercises]);
  const menuEx = exercises.find((e) => e.id === menuFor && e.id !== null) as (LoggerExercise & { id: string }) | undefined;
  const menuIndex = menuEx ? exercises.indexOf(menuEx) : -1;

  const pick = (slugs: readonly string[], asSuperset = false) => {
    const p = picker;
    setPicker(null);
    if (!p || slugs.length === 0) return;
    start(async () => {
      setError(null);
      try {
        const err =
          p.mode === "add"
            ? await addExercisesToWorkout(workoutId, slugs, asSuperset)
            : await replaceExercise({ id: p.id, exerciseSlug: slugs[0] }).then((r) => (r.ok ? null : r.error));
        if (err) setError(err);
      } catch {
        setError("Changing exercises needs a connection. Try again when you have signal.");
      }
      router.refresh();
    });
  };

  const saveOrder = (ids: string[]) =>
    start(async () => {
      setReorderError(null);
      try {
        const r = await reorderExercises({ workoutId, ids });
        if (!r.ok) return setReorderError(r.error);
      } catch {
        return setReorderError("No connection. Try again when you have signal.");
      }
      setReordering(false);
      router.refresh();
    });

  const save = () =>
    start(async () => {
      setError(null);
      setFieldErrors({});
      try {
        let rowsOk = true;
        for (const flush of [...flushers.current.values()]) if (!(await flush())) rowsOk = false;
        if (!rowsOk) {
          setError("Some sets couldn't be saved. Fix the rows marked in red, then tap Save again.");
          return;
        }
        const r = await updateWorkoutDetails({
          workoutId,
          name,
          notes,
          date,
          startTime,
          durationMinutes,
          ...(place !== (details.place ?? "") ? { place } : {}), // only when changed ("" clears it)
        });
        if (!r.ok) {
          setError(r.error);
          setFieldErrors(r.fieldErrors ?? {});
          return;
        }
      } catch {
        setError("No connection. Your changes are still here; save when you have signal.");
        return;
      }
      // The action revalidated the summary (and everything derived from workouts), so it renders fresh.
      router.push(`/workout/history/${workoutId}`);
    });

  const fieldError = (k: string) =>
    fieldErrors[k] ? (
      <span id={`${k}-error`} className="text-[13px] leading-[18px] font-medium text-danger-text">
        {fieldErrors[k]}
      </span>
    ) : null;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader title="Edit workout" back={{ href: `/workout/history/${workoutId}`, label: "Summary" }} />
      <dl className="grid grid-cols-3 gap-2 border-b border-border/70 pb-3">
        <div className="min-w-0">
          <dt className="type-overline text-muted-foreground">Duration</dt>
          <dd className="truncate text-lg font-semibold tabular-nums">{Number.isFinite(durationMinutes) && durationMinutes > 0 ? formatElapsed(durationMinutes * 60) : "–"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="type-overline text-muted-foreground">Volume</dt>
          <dd className="truncate text-lg font-semibold tabular-nums">{formatVolume(stats.volumeKg, units.weight)}</dd>
        </div>
        <div className="min-w-0">
          <dt className="type-overline text-muted-foreground">Sets</dt>
          <dd className="truncate text-lg font-semibold tabular-nums">{stats.setsDone}</dd>
        </div>
      </dl>

      <section aria-label="Workout details" className="grid gap-4 rounded-2xl border border-border/70 bg-card p-4 shadow-card">
        <label className="grid gap-1.5 text-sm font-medium">
          Title
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required className={INPUT} aria-invalid={Boolean(fieldErrors.name)} />
          {fieldError("name")}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="grid gap-1.5 text-sm font-medium">
            Date
            <Input type="date" value={date} max={details.today} onChange={(e) => setDate(e.target.value)} required className={INPUT} aria-invalid={Boolean(fieldErrors.date)} />
            {fieldError("date")}
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Start time
            <Input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} required className={INPUT} aria-invalid={Boolean(fieldErrors.startTime)} />
            {fieldError("startTime")}
          </label>
        </div>
        <fieldset className="grid gap-1.5">
          <legend className="mb-1.5 text-sm font-medium">Duration</legend>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={24}
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                aria-label="Duration hours"
                className={cn(INPUT, "text-center tabular-nums")}
                aria-invalid={Boolean(fieldErrors.durationMinutes)}
              />
              h
            </label>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                aria-label="Duration minutes"
                className={cn(INPUT, "text-center tabular-nums")}
                aria-invalid={Boolean(fieldErrors.durationMinutes)}
              />
              min
            </label>
          </div>
          {fieldError("durationMinutes")}
        </fieldset>
        <PlaceField value={place} onChange={setPlace} recent={details.recentPlaces} error={fieldErrors.place} />
        <label className="grid gap-1.5 text-sm font-medium">
          Notes <span className="font-normal text-muted-foreground">(optional)</span>
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            rows={2}
            className="min-h-20 font-normal"
            placeholder="How did it feel?"
          />
          {fieldError("notes")}
        </label>
      </section>

      {exercises.length === 0 && (
        <EmptyState icon={Dumbbell}>
          <span className="mb-1 block text-[15px] font-medium text-foreground">No exercises</span>
          Add the exercises you did and tick each set.
        </EmptyState>
      )}

      {exercises.length > 0 && (
        <div className="-mx-4 border-t-8 border-t-surface-2">
      {exercises.map((ex) => (
        <ExerciseCard
          key={`${ex.id ?? "x"}-${ex.slug}`}
          ex={ex}
          workoutId={workoutId}
          units={units}
          editing
          registerFlush={registerFlush}
          onSetSaved={noRest}
          onSetsChange={onSetsChange}
          onOpenMenu={
            ex.id
              ? (view = "menu") => {
                  setMenuView(view);
                  setMenuFor(ex.id);
                }
              : undefined
          }
          supersetLabel={ex.supersetGroup !== null ? `Superset ${groups.get(ex.supersetGroup)}` : null}
        />
      ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm font-medium text-danger-text">
          {error}
        </p>
      )}

      <Button variant="tonal" size="lg" onClick={() => setPicker({ mode: "add" })} disabled={pending}>
        <Plus aria-hidden /> Add exercise
      </Button>
      <p className="text-center text-[13px] leading-[18px] text-muted-foreground">
        Ticked sets and exercise changes save straight away. Save stores any other changed sets and the details above. Records and stats update
        from what you save.
      </p>

      <StickyActionBar>
        <Button size="lg" onClick={save} disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </StickyActionBar>

      <DeleteWorkout workoutId={workoutId} name={details.name} />

      {menuEx && (
        <ExerciseActions
          initialView={menuView}
          ex={menuEx}
          isFirst={menuIndex === 0}
          isLast={menuIndex === exercises.length - 1}
          onClose={() => setMenuFor(null)}
          onReplace={() => {
            setMenuFor(null);
            setPicker({ mode: "replace", id: menuEx.id });
          }}
          loggedSets={Math.max(menuEx.saved.length, logged[menuEx.slug]?.length ?? 0)}
          allowReplaceLogged
          onChanged={() => router.refresh()}
          onReorder={() => {
            setMenuFor(null);
            setReorderError(null);
            setReordering(true);
          }}
        />
      )}

      <ReorderSheet
        open={reordering}
        items={exercises.filter((e) => e.id !== null).map((e) => ({ key: e.id!, label: e.name }))}
        onClose={() => setReordering(false)}
        onSave={saveOrder}
        pending={pending}
        error={reorderError}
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
        onPick={(slug) => pick([slug])}
        onPickMany={picker?.mode === "add" ? pick : undefined}
        workoutId={picker?.mode === "add" ? workoutId : undefined}
      />
    </div>
  );
}
