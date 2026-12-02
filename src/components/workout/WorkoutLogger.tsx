"use client";

import { ChevronDown, CircleAlert, CloudOff, Dumbbell, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { addExercise, discardWorkout, finishWorkout, reorderExercises, replaceExercise, setSuperset } from "@/app/(app)/workout/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DISCLAIMER } from "@/lib/config";
import { DEFAULT_UNITS, formatVolume, type Units } from "@/lib/units";
import { loadRest, saveRest } from "@/lib/workouts/restStore";
import { formatElapsed, liveStats, type LoggerExercise } from "@/lib/workouts/viewModel";
import { restNextLabel } from "@/lib/workouts/restNext";
import { ExerciseActions, type ExerciseMenuView } from "./ExerciseActions";
import { ExerciseCard, type LoggedSet, type PendingApi } from "./ExerciseCard";
import { ExercisePicker, type PickerExercise } from "./ExercisePicker";
import { OutboxProvider, useOutbox } from "./Outbox";
import { ReorderSheet } from "./ReorderSheet";
import { RestTimer, type RestState } from "./RestTimer";
import { Sheet } from "./Sheet";

/** Keeps the screen on while a workout is open (where the browser supports it). */
function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    let cancelled = false;
    const request = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: {
            request: (t: "screen") => Promise<{ release: () => Promise<void> }>;
          };
        };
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

interface LoggerProps {
  workoutId: string;
  name?: string;
  /** Epoch ms when the workout started. */
  startedAt?: number | null;
  isDeload: boolean;
  exercises: LoggerExercise[];
  library?: readonly PickerExercise[];
  /** Units to show and type weights/distances in (values are always sent as kg and metres). */
  units?: Units;
  /** Exercises you logged recently, most recent first (shown first in the picker). */
  recent?: readonly string[];
}

/** The live workout screen. Sets save through an outbox, so logging keeps working without signal. */
export function WorkoutLogger(props: LoggerProps) {
  return (
    <OutboxProvider>
      <LoggerBody {...props} />
    </OutboxProvider>
  );
}

function LoggerBody({ workoutId, name = "Workout", startedAt = null, isDeload, exercises, library = [], units = DEFAULT_UNITS, recent = [] }: LoggerProps) {
  const router = useRouter();
  const outbox = useOutbox();
  const waiting = outbox.queue.filter((q) => q.input.workoutId === workoutId).length;
  const restoredSlugs = useMemo(
    () => new Set(outbox.restored.filter((q) => q.input.workoutId === workoutId).map((q) => q.input.exerciseSlug)),
    [outbox.restored, workoutId],
  );
  const nameOf = (slug: string) => exercises.find((e) => e.slug === slug)?.name ?? slug;
  const [rest, setRestState] = useState<RestState | null>(null);
  // The rest timer is kept in this browser so it keeps running (and shows in the mini bar) if you leave this screen.
  const setRest = useCallback(
    (next: RestState | null | ((r: RestState | null) => RestState | null)) =>
      setRestState((r) => {
        const v = typeof next === "function" ? next(r) : next;
        saveRest(workoutId, v);
        return v;
      }),
    [workoutId],
  );
  useEffect(() => {
    const stored = loadRest(workoutId);
    if (!stored || stored.endsAt < Date.now() - 60_000) return;
    const t = setTimeout(() => setRestState(stored), 0);
    return () => clearTimeout(t);
  }, [workoutId]);
  const pendingApis = useRef(new Map<string, PendingApi>());
  const registerPending = useCallback((slug: string, api: PendingApi | null) => {
    if (api) pendingApis.current.set(slug, api);
    else pendingApis.current.delete(slug);
  }, []);
  const [unticked, setUnticked] = useState(0);
  const [title, setTitle] = useState(name);
  const [logged, setLogged] = useState<Record<string, LoggedSet[]>>({});
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [menuView, setMenuView] = useState<ExerciseMenuView>("menu");
  const [picker, setPicker] = useState<{ mode: "add" } | { mode: "replace"; id: string } | null>(null);
  const openFinish = () => {
    setError(null);
    setUnticked([...pendingApis.current.values()].reduce((t, a) => t + a.count(), 0));
    setFinishing(true);
  };
  const logUnticked = () =>
    start(async () => {
      setError(null);
      const results = await Promise.all([...pendingApis.current.values()].map((a) => a.completeAll()));
      if (results.some((ok) => !ok)) setError("Some sets couldn't be logged. Check the highlighted rows.");
      else setUnticked(0);
    });
  const [finishing, setFinishing] = useState(false);
  const [reordering, setReordering] = useState(false);
  const [reorderError, setReorderError] = useState<string | null>(null);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // After Finish, the server redirects and Next keeps this page mounted but hidden (its effects are
  // cleaned up). Close the sheets then, or they reopen over the summary/edit screen when shown again.
  useEffect(
    () => () => {
      setFinishing(false);
      setConfirmingDiscard(false);
    },
    [],
  );
  useWakeLock();
  const elapsed = useElapsed(startedAt);

  const onSetsChange = useCallback((slug: string, sets: LoggedSet[]) => setLogged((l) => ({ ...l, [slug]: sets })), []);
  const stats = liveStats(Object.values(logged).flat());

  // Superset label ("Superset A") and whether rest starts after a set (only after the last exercise of a superset).
  const groups = useMemo(() => {
    const letters = new Map<number, string>();
    for (const e of exercises)
      if (e.supersetGroup !== null && !letters.has(e.supersetGroup)) letters.set(e.supersetGroup, String.fromCharCode(65 + letters.size));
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
    // A superset rests after its last exercise; the next round starts from the group's first exercise with sets left.
    const g = exercises[i].supersetGroup;
    const members = g === null ? [i] : exercises.flatMap((e, j) => (e.supersetGroup === g ? [j] : []));
    const group = members.map((j) => ({
      name: exercises[j].name,
      next: j === i ? next : pendingApis.current.get(exercises[j].slug)?.nextSet(),
    }));
    setRest({
      endsAt: Date.now() + restSeconds * 1000,
      totalSeconds: restSeconds,
      next: restNextLabel(group, members.indexOf(i)),
    });
  };

  const pick = (slugs: readonly string[], asSuperset = false) => {
    const p = picker;
    setPicker(null);
    if (!p || slugs.length === 0) return;
    start(async () => {
      setError(null);
      try {
        if (p.mode === "replace") {
          const r = await replaceExercise({ id: p.id, exerciseSlug: slugs[0] });
          if (!r.ok) setError(r.error);
        } else {
          const added: string[] = [];
          for (const slug of slugs) {
            const r = await addExercise({ workoutId, exerciseSlug: slug });
            if (!r.ok) {
              setError(r.error);
              break;
            }
            if (r.id) added.push(r.id);
          }
          // Superset: link each new exercise with the next one.
          if (asSuperset && added.length > 1) {
            for (const id of added.slice(0, -1)) {
              const r = await setSuperset({ id, join: true });
              if (!r.ok) {
                setError(r.error);
                break;
              }
            }
          }
        }
      } catch {
        setError("Changing exercises needs a connection. Try again when you have signal.");
      }
      router.refresh();
    });
  };

  const finish = () =>
    start(async () => {
      setError(null);
      // Every set must be on the server before the workout is closed and summarised.
      const left = (await outbox.flush()).filter((q) => q.input.workoutId === workoutId).length;
      if (left > 0) {
        setError(`${left} ${left === 1 ? "set is" : "sets are"} still saved only on this phone. Finish when you have signal; nothing is lost meanwhile.`);
        return;
      }
      let r: Awaited<ReturnType<typeof finishWorkout>>;
      try {
        r = await finishWorkout({
          workoutId,
          notes,
          name: title.trim() || name,
        });
      } catch {
        setError("No connection. Your sets are safe; finish when you have signal.");
        return;
      }
      if (r && !r.ok)
        setError(r.error); // success redirects
      else saveRest(workoutId, null);
    });

  // Confirmation is shown in the page (browser confirm() pop-ups are blocked in some browsers and
  // embedded views, which made Discard silently do nothing).
  const discard = () =>
    start(async () => {
      setError(null);
      await outbox.discardWhere((q) => q.input.workoutId === workoutId);
      saveRest(workoutId, null);
      const r = await discardWorkout({ id: workoutId });
      if (r && !r.ok) {
        setError(r.error);
        setConfirmingDiscard(false);
      }
    });

  const saveOrder = (ids: string[]) =>
    start(async () => {
      setReorderError(null);
      let r: Awaited<ReturnType<typeof reorderExercises>>;
      try {
        r = await reorderExercises({ workoutId, ids });
      } catch {
        setReorderError("Reordering needs a connection. Try again when you have signal.");
        return;
      }
      if (!r.ok) return setReorderError(r.error);
      setReordering(false);
      router.refresh();
    });

  const menuEx = exercises.find((e) => e.id === menuFor && e.id !== null) as (LoggerExercise & { id: string }) | undefined;
  const menuIndex = menuEx ? exercises.indexOf(menuEx) : -1;
  const inWorkout = useMemo(() => new Set(exercises.map((e) => e.slug)), [exercises]);

  return (
    <div className="grid gap-4 pb-24">
      <header className="sticky top-0 z-20 -mx-4 border-b bg-background/95 px-4 pt-2 pb-3 backdrop-blur">
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
          <Link
            href="/workout"
            className="-ml-2 grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Minimise workout (it keeps running)"
            title="Minimise"
          >
            <ChevronDown className="size-6" aria-hidden />
          </Link>
          <h1 className="truncate text-center text-base font-semibold">{name}</h1>
          <Button size="sm" className="h-9 bg-brand px-4 font-semibold text-brand-foreground hover:bg-brand/90" onClick={openFinish}>
            Finish
          </Button>
        </div>
        <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">Duration</dt>
            <dd className="font-semibold text-brand-text tabular-nums">{formatElapsed(elapsed)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Volume</dt>
            <dd className="font-semibold tabular-nums">{formatVolume(stats.volumeKg, units.weight)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Sets</dt>
            <dd className="font-semibold tabular-nums">{stats.setsDone}</dd>
          </div>
        </dl>
      </header>

      {(waiting > 0 || !outbox.online) && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-sky-500/40 bg-sky-500/5 px-3 py-2.5 text-sm">
          <CloudOff className="mt-0.5 size-4 shrink-0 text-sky-600 dark:text-sky-400" aria-hidden />
          <span>
            {outbox.online ? "Uploading" : "Offline"}
            {waiting > 0 ? ` · ${waiting} ${waiting === 1 ? "set" : "sets"} saved on this phone. ` : ". "}
            Keep logging; {waiting > 0 ? "they upload" : "sets upload"} automatically when you have signal.
          </span>
        </p>
      )}

      {outbox.failed.length > 0 && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden />
          <AlertTitle>Some sets couldn&apos;t be uploaded</AlertTitle>
          <AlertDescription>
            <ul className="grid gap-0.5">
              {outbox.failed.map((f) => (
                <li key={f.key}>
                  {nameOf(f.exerciseSlug)}, set {f.setNumber}: {f.error}
                </li>
              ))}
            </ul>
            <button type="button" className="mt-1 underline" onClick={() => outbox.dismissFailed()}>
              OK
            </button>
          </AlertDescription>
        </Alert>
      )}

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

      {exercises.length > 0 && (
        <div className="-mx-4 -mt-4 border-t-0">
          {exercises.map((ex, i) => (
            <ExerciseCard
              key={`${ex.id ?? "x"}-${ex.slug}${restoredSlugs.has(ex.slug) ? "-restored" : ""}`}
              ex={ex}
              workoutId={workoutId}
              units={units}
              onSetSaved={onSetSaved(i)}
              onSetsChange={onSetsChange}
              registerPending={registerPending}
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
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Button
        className="h-12 bg-brand text-base font-semibold text-brand-foreground hover:bg-brand/90"
        onClick={() => setPicker({ mode: "add" })}
        disabled={pending}
      >
        <Plus aria-hidden /> Add exercise
      </Button>
      <Button
        variant="ghost"
        className="-mt-2 h-11 font-semibold text-destructive hover:bg-destructive/5 hover:text-destructive"
        onClick={() => {
          setConfirmingDiscard(true);
          setFinishing(true);
        }}
        disabled={pending}
      >
        Discard workout
      </Button>
      <p className="text-center text-xs text-muted-foreground">Each set saves when you tap ✓, even without signal. You can leave and come back. {DISCLAIMER}</p>

      <Sheet open={finishing} onClose={() => setFinishing(false)} title="Finish workout?">
        <dl className="grid grid-cols-3 gap-2 rounded-xl bg-muted/50 p-3 text-center">
          <div>
            <dt className="text-xs text-muted-foreground">Duration</dt>
            <dd className="font-semibold tabular-nums">{formatElapsed(elapsed)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Volume</dt>
            <dd className="font-semibold tabular-nums">{formatVolume(stats.volumeKg, units.weight)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Sets</dt>
            <dd className="font-semibold tabular-nums">{stats.setsDone}</dd>
          </div>
        </dl>
        {unticked > 0 && (
          <div role="group" aria-labelledby="unticked-q" className="grid gap-2 rounded-lg border border-amber-500/50 bg-amber-500/5 p-3">
            <p id="unticked-q" className="text-sm font-medium">
              {unticked} {unticked === 1 ? "set isn't" : "sets aren't"} ticked. Log {unticked === 1 ? "it" : "them"} with the values shown, or finish without{" "}
              {unticked === 1 ? "it" : "them"}.
            </p>
            <div className="flex gap-2">
              <Button className="h-10 flex-1" onClick={logUnticked} disabled={pending}>
                Log {unticked === 1 ? "it" : "them"}
              </Button>
              <Button variant="outline" className="h-10 flex-1" onClick={() => setUnticked(0)} disabled={pending}>
                Leave out
              </Button>
            </div>
          </div>
        )}
        <label className="grid gap-1.5 text-sm font-medium">
          Title
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={40}
            className="h-11 rounded-lg border border-input bg-background px-3 text-base font-normal"
          />
        </label>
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
        <Button className="h-12 bg-brand font-semibold text-brand-foreground hover:bg-brand/90" onClick={finish} disabled={pending}>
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
          initialView={menuView}
          ex={menuEx}
          isFirst={menuIndex === 0}
          isLast={menuIndex === exercises.length - 1}
          onClose={() => setMenuFor(null)}
          onReplace={() => {
            setMenuFor(null);
            setPicker({ mode: "replace", id: menuEx.id });
          }}
          loggedSets={menuEx.saved.length + (logged[menuEx.slug]?.length ?? 0)}
          onRemoved={() => void outbox.discardWhere((q) => q.input.workoutId === workoutId && q.input.exerciseSlug === menuEx.slug)}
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
        items={exercises
          .filter((e) => e.id !== null)
          .map((e) => ({
            key: e.id!,
            label: e.name,
            detail: e.supersetGroup !== null ? `Superset ${groups.get(e.supersetGroup)}` : undefined,
          }))}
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
        recent={recent}
        workoutId={picker?.mode === "add" ? workoutId : undefined}
      />

      <RestTimer
        rest={rest}
        onAdjust={(s) =>
          setRest((r) =>
            r === null
              ? null
              : {
                  ...r,
                  endsAt: Math.max(Date.now(), r.endsAt + s * 1000),
                  totalSeconds: Math.max(1, r.totalSeconds + s),
                },
          )
        }
        onClose={() => setRest(null)}
      />
    </div>
  );
}
