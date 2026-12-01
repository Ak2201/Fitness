"use client";

import { ChevronLeft, CircleAlert, Dumbbell, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { addExercise, discardWorkout, finishWorkout, replaceExercise } from "@/app/(app)/workout/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DISCLAIMER } from "@/lib/config";
import { formatElapsed, liveStats, type LoggerExercise } from "@/lib/workouts/viewModel";
import { ExerciseActions } from "./ExerciseActions";
import { ExerciseCard, type LoggedSet } from "./ExerciseCard";
import { ExercisePicker, type PickerExercise } from "./ExercisePicker";
import { RestTimer, type RestState } from "./RestTimer";
import { Sheet } from "./Sheet";

/** Keeps the screen on while a workout is open (where the browser supports it). */
function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
        if (nav.wakeLock && document.visibilityState === "visible") lock = await nav.wakeLock.request("screen");
        if (cancelled) await lock?.release();
      } catch {
        // Not supported or not allowed (e.g. low battery): the workout still works.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void request();
    };
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void lock?.release().catch(() => {});
    };
  }, []);
}

function useElapsed(startedAt: number | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (startedAt === null) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [startedAt]);
  return startedAt !== null && now !== null ? (now - startedAt) / 1000 : 0;
}

export function WorkoutLogger({
  workoutId,
  name = "Workout",
  startedAt = null,
  isDeload,
  exercises,
  library = [],
}: {
  workoutId: string;
  name?: string;
  /** Epoch ms when the workout started. */
  startedAt?: number | null;
  isDeload: boolean;
  exercises: LoggerExercise[];
  library?: readonly PickerExercise[];
}) {
  const router = useRouter();
  const [rest, setRest] = useState<RestState | null>(null);
  const [logged, setLogged] = useState<Record<string, LoggedSet[]>>({});
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ mode: "add" } | { mode: "replace"; id: string } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  useWakeLock();
  const elapsed = useElapsed(startedAt);

  const onSetsChange = useCallback((slug: string, sets: LoggedSet[]) => setLogged((l) => ({ ...l, [slug]: sets })), []);
  const stats = liveStats(Object.values(logged).flat());

  // Superset label ("Superset A") and whether rest starts after a set (only after the last exercise of a superset).
  const groups = useMemo(() => {
    const letters = new Map<number, string>();
    for (const e of exercises) if (e.supersetGroup !== null && !letters.has(e.supersetGroup)) letters.set(e.supersetGroup, String.fromCharCode(65 + letters.size));
    return letters;
  }, [exercises]);
  const restsAfter = (i: number) => {
    const g = exercises[i].supersetGroup;
    return g === null || exercises[i + 1]?.supersetGroup !== g;
  };

  const onSetSaved = (i: number) => (restSeconds: number, next: string | undefined) => {
    if (!restsAfter(i)) {
      setRest(null);
      return;
    }
    if (restSeconds <= 0) return setRest(null);
    setRest({ endsAt: Date.now() + restSeconds * 1000, totalSeconds: restSeconds, next });
  };

  const pick = (slug: string) => {
    const p = picker;
    setPicker(null);
    if (!p) return;
    start(async () => {
      setError(null);
      const r = p.mode === "add" ? await addExercise({ workoutId, exerciseSlug: slug }) : await replaceExercise({ id: p.id, exerciseSlug: slug });
      if (!r.ok) setError(r.error);
      router.refresh();
    });
  };

  const finish = () =>
    start(async () => {
      setError(null);
      const r = await finishWorkout({ workoutId, notes });
      if (r && !r.ok) setError(r.error); // success redirects
    });

  // Confirmation is shown in the page (browser confirm() pop-ups are blocked in some browsers and
  // embedded views, which made Discard silently do nothing).
  const discard = () =>
    start(async () => {
      setError(null);
      const r = await discardWorkout({ id: workoutId });
      if (r && !r.ok) {
        setError(r.error);
        setConfirmingDiscard(false);
      }
    });

  const menuEx = exercises.find((e) => e.id === menuFor && e.id !== null) as (LoggerExercise & { id: string }) | undefined;
  const menuIndex = menuEx ? exercises.indexOf(menuEx) : -1;
  const inWorkout = useMemo(() => new Set(exercises.map((e) => e.slug)), [exercises]);

  return (
    <div className="grid gap-4 pb-24">
      <header className="sticky top-0 z-20 -mx-4 border-b bg-background/95 px-4 pt-2 pb-3 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <Link href="/workout" className="-ml-2 flex items-center gap-0.5 rounded-lg px-2 py-1 text-sm text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" aria-hidden /> Workout
          </Link>
          <Button size="sm" className="h-9 bg-emerald-600 px-4 font-semibold text-white hover:bg-emerald-600/90" onClick={() => setFinishing(true)}>
            Finish
          </Button>
        </div>
        <h1 className="mt-1 text-xl font-semibold tracking-tight">{name}</h1>
        <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Duration</dt>
            <dd className="font-semibold text-primary tabular-nums">{formatElapsed(elapsed)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Volume</dt>
            <dd className="font-semibold tabular-nums">{stats.volumeKg.toLocaleString("en-US")} kg</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Sets</dt>
            <dd className="font-semibold tabular-nums">{stats.setsDone}</dd>
          </div>
        </dl>
      </header>

      {isDeload && (
        <Alert>
          <CircleAlert aria-hidden />
          <AlertTitle>Deload week</AlertTitle>
          <AlertDescription>Fewer sets and about 90% of your usual weight, to let your body recover. Back to normal next week.</AlertDescription>
        </Alert>
      )}

      {exercises.length === 0 && (
        <div className="grid place-items-center gap-2 rounded-2xl border border-dashed p-8 text-center">
          <Dumbbell className="size-8 text-muted-foreground" aria-hidden />
          <p className="font-medium">No exercises yet</p>
          <p className="text-sm text-muted-foreground">Add exercises to start logging sets.</p>
        </div>
      )}

      {exercises.map((ex, i) => (
        <ExerciseCard
          key={`${ex.id ?? "x"}-${ex.slug}`}
          ex={ex}
          workoutId={workoutId}
          onSetSaved={onSetSaved(i)}
          onSetsChange={onSetsChange}
          onOpenMenu={ex.id ? () => setMenuFor(ex.id) : undefined}
          supersetLabel={ex.supersetGroup !== null ? `Superset ${groups.get(ex.supersetGroup)}` : null}
        />
      ))}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button variant="outline" className="h-12 border-primary/40 text-primary" onClick={() => setPicker({ mode: "add" })} disabled={pending}>
        <Plus aria-hidden /> Add exercise
      </Button>
      <p className="text-center text-xs text-muted-foreground">Each set saves when you tap ✓. You can leave and come back. {DISCLAIMER}</p>

      <Sheet open={finishing} onClose={() => setFinishing(false)} title="Finish workout?">
        <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-3 text-center">
          <div>
            <dt className="text-xs text-muted-foreground">Duration</dt>
            <dd className="font-semibold tabular-nums">{formatElapsed(elapsed)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Volume</dt>
            <dd className="font-semibold tabular-nums">{stats.volumeKg.toLocaleString("en-US")} kg</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Sets</dt>
            <dd className="font-semibold tabular-nums">{stats.setsDone}</dd>
          </div>
        </dl>
        <label className="grid gap-1.5 text-sm font-medium">
          Notes <span className="font-normal text-muted-foreground">(optional)</span>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            rows={2}
            className="rounded-lg border border-input bg-background px-3 py-2 text-base font-normal"
            placeholder="How did it feel?"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button className="h-12 bg-emerald-600 text-white hover:bg-emerald-600/90" onClick={finish} disabled={pending}>
          {pending ? "Saving…" : "Finish workout"}
        </Button>
        {confirmingDiscard ? (
          <div role="alertdialog" aria-labelledby="discard-q" className="grid gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
            <p id="discard-q" className="text-sm font-medium">
              Discard this workout and all its sets? This can&apos;t be undone.
            </p>
            <div className="flex gap-2">
              <Button variant="destructive" className="h-10 flex-1" onClick={discard} disabled={pending}>
                {pending ? "Discarding…" : "Yes, discard"}
              </Button>
              <Button variant="outline" className="h-10 flex-1" onClick={() => setConfirmingDiscard(false)} disabled={pending}>
                Keep workout
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="ghost" className="text-destructive" onClick={() => setConfirmingDiscard(true)} disabled={pending}>
            Discard workout
          </Button>
        )}
      </Sheet>

      {menuEx && (
        <ExerciseActions
          ex={menuEx}
          isFirst={menuIndex === 0}
          isLast={menuIndex === exercises.length - 1}
          onClose={() => setMenuFor(null)}
          onReplace={() => {
            setMenuFor(null);
            setPicker({ mode: "replace", id: menuEx.id });
          }}
          onChanged={() => router.refresh()}
        />
      )}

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
        workoutId={picker?.mode === "add" ? workoutId : undefined}
      />

      <RestTimer
        rest={rest}
        onAdjust={(s) => setRest((r) => (r === null ? null : { ...r, endsAt: Math.max(Date.now(), r.endsAt + s * 1000), totalSeconds: Math.max(1, r.totalSeconds + s) }))}
        onClose={() => setRest(null)}
      />
    </div>
  );
}
