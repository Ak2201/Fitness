"use client";

import { ChevronDown, CircleAlert, CloudOff, Dumbbell, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { discardWorkout, finishWorkout, reorderExercises, replaceExercise } from "@/app/(app)/workout/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DISCLAIMER } from "@/lib/config";
import { DEFAULT_UNITS, formatVolume, type Units } from "@/lib/units";
import { loadRest, saveRest } from "@/lib/workouts/restStore";
import { DEFAULT_WORKOUT_SETTINGS, type WorkoutSettings } from "@/lib/workouts/settings";
import { nextSupersetMember } from "@/lib/workouts/supersets";
import { formatElapsed, liveStats, type LoggerExercise } from "@/lib/workouts/viewModel";
import { restNextLabel } from "@/lib/workouts/restNext";
import { addExercisesToWorkout } from "./addExercises";
import { ExerciseActions, type ExerciseMenuView } from "./ExerciseActions";
import { ExerciseCard, type LoggedSet, type PendingApi } from "./ExerciseCard";
import { ExercisePicker, type PickerExercise } from "./ExercisePicker";
import { OutboxProvider, useOutbox } from "./Outbox";
import { ReorderSheet } from "./ReorderSheet";
import { RestTimer, type RestState } from "./RestTimer";
import { Sheet } from "./Sheet";
import { PlaceField } from "./PlaceField";

/**
 * Keeps the screen on while a workout is open (Screen Wake Lock, where the browser supports it; silently skipped
 * elsewhere). The browser drops the lock when the page is hidden, so it is taken again when the page is shown.
 */
function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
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
  }, [enabled]);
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
  /** The user's workout settings (rest rules, sound, vibration, RPE, keep screen on, superset auto-scroll). */
  settings?: WorkoutSettings;
  /** Places you tagged recently, newest first (Phase 16: "Where" on the finish sheet). */
  recentPlaces?: readonly string[];
}

/** The live workout screen. Sets save through an outbox, so logging keeps working without signal. */
export function WorkoutLogger(props: LoggerProps) {
  return (
    <OutboxProvider>
      <LoggerBody {...props} />
    </OutboxProvider>
  );
}

function LoggerBody({
  workoutId,
  name = "Workout",
  startedAt = null,
  isDeload,
  exercises,
  library = [],
  units = DEFAULT_UNITS,
  recent = [],
  settings = DEFAULT_WORKOUT_SETTINGS,
  recentPlaces = [],
}: LoggerProps) {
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
  // The latest value is mirrored in a ref so it can be stored from the event that changed it, not from inside a
  // state updater (those run while rendering, and storing notifies the mini workout bar).
  const restNow = useRef<RestState | null>(null);
  const setRest = useCallback(
    (next: RestState | null | ((r: RestState | null) => RestState | null)) => {
      const v = typeof next === "function" ? next(restNow.current) : next;
      restNow.current = v;
      setRestState(v);
      saveRest(workoutId, v);
    },
    [workoutId],
  );
  useEffect(() => {
    const stored = loadRest(workoutId);
    if (!stored || stored.endsAt < Date.now() - 60_000) return;
    const t = setTimeout(() => {
      restNow.current = stored;
      setRestState(stored);
    }, 0);
    return () => clearTimeout(t);
  }, [workoutId]);
  // Focus mode (bottom-stack contract): the phone tab bar is hidden while this screen is really shown. Next keeps a
  // page it has left mounted but hidden (effects cleaned up), so the mark is taken off then and put back on return.
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    el.setAttribute("data-focus-mode", "");
    return () => el.removeAttribute("data-focus-mode");
  }, []);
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
  const [place, setPlace] = useState(""); // Phase 16: where you trained
  const [placeError, setPlaceError] = useState<string | undefined>(undefined);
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
  useWakeLock(settings.keepScreenOn);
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

  // Superset auto-scroll: after a set, bring the next member's next set into view and focus it.
  const goToNextInSuperset = (i: number, next: string | undefined) => {
    const g = exercises[i].supersetGroup;
    if (g === null || !settings.supersetAutoScroll) return;
    const members = exercises.flatMap((e, j) => (e.supersetGroup === g ? [j] : []));
    const open = members.map((j) => (j === i ? next !== undefined : pendingApis.current.get(exercises[j].slug)?.nextSet() !== undefined));
    const k = nextSupersetMember(open, members.indexOf(i));
    if (k !== null) pendingApis.current.get(exercises[members[k]].slug)?.focusNext();
  };

  const onSetSaved = (i: number) => (restSeconds: number, next: string | undefined) => {
    goToNextInSuperset(i, next);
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
          const err = await addExercisesToWorkout(workoutId, slugs, asSuperset);
          if (err) setError(err);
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
          ...(place.trim() ? { place } : {}),
        });
      } catch {
        setError("No connection. Your sets are safe; finish when you have signal.");
        return;
      }
      if (r && !r.ok) {
        setError(r.error); // success redirects
        setPlaceError(r.fieldErrors?.place);
      } else saveRest(workoutId, null);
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
    <div ref={root} data-focus-mode className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <header className="sticky top-0 z-20 -mx-4 -mt-5 border-b border-border/70 bg-background/90 px-4 backdrop-blur md:-mt-8">
        <div className="grid h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
          <Link
            href="/workout"
            className="-ml-2 grid size-11 place-items-center rounded-full text-muted-foreground transition-colors duration-(--dur-fast) hover:bg-surface-2 hover:text-foreground"
            aria-label="Minimise workout (it keeps running)"
            title="Minimise"
          >
            <ChevronDown className="size-6" aria-hidden />
          </Link>
          <h1 className="truncate text-center text-base font-semibold">{name}</h1>
          <Button size="sm" className="relative px-4 font-semibold after:absolute after:-inset-1" onClick={openFinish}>
            Finish
          </Button>
        </div>
      </header>

      <dl className="-mt-1 grid grid-cols-3 gap-2 border-b border-border/70 pb-3">
        <div className="min-w-0">
          <dt className="type-overline text-muted-foreground">Duration</dt>
          <dd className="truncate text-lg font-semibold text-brand-text tabular-nums">{formatElapsed(elapsed)}</dd>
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

      {(waiting > 0 || !outbox.online) && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-warning-soft px-3.5 py-3 text-sm">
          <CloudOff className="mt-0.5 size-4 shrink-0 text-warning-text" aria-hidden />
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
            <button type="button" className="mt-1 inline-flex h-11 items-center font-medium text-foreground underline underline-offset-4" onClick={() => outbox.dismissFailed()}>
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
        <EmptyState icon={Dumbbell}>
          <span className="mb-1 block text-[15px] font-medium text-foreground">No exercises yet</span>
          Add exercises to start logging sets.
        </EmptyState>
      )}

      {exercises.length > 0 && (
        <div className="-mx-4 -mt-4 border-t-0">
          {exercises.map((ex, i) => (
            <ExerciseCard
              key={`${ex.id ?? "x"}-${ex.slug}${restoredSlugs.has(ex.slug) ? "-restored" : ""}`}
              ex={ex}
              workoutId={workoutId}
              units={units}
              settings={settings}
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
        <p role="alert" className="text-sm font-medium text-danger-text">
          {error}
        </p>
      )}

      <Button variant="tonal" size="lg" onClick={() => setPicker({ mode: "add" })} disabled={pending}>
        <Plus aria-hidden /> Add exercise
      </Button>
      <Button
        variant="destructive"
        className="-mt-1"
        onClick={() => {
          setConfirmingDiscard(true);
          setFinishing(true);
        }}
        disabled={pending}
      >
        Discard workout
      </Button>
      <p className="text-center text-[13px] leading-[18px] text-muted-foreground">Each set saves when you tap ✓, even without signal. You can leave and come back. {DISCLAIMER}</p>

      <Sheet open={finishing} onClose={() => setFinishing(false)} title="Finish workout?">
        <dl className="grid grid-cols-3 gap-2 rounded-xl bg-surface-2 p-3 text-center">
          <div className="min-w-0">
            <dt className="type-overline text-muted-foreground">Duration</dt>
            <dd className="truncate text-lg font-semibold tabular-nums">{formatElapsed(elapsed)}</dd>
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
        {unticked > 0 && (
          <div role="group" aria-labelledby="unticked-q" className="grid gap-3 rounded-xl bg-warning-soft p-3.5">
            <p id="unticked-q" className="text-sm font-medium">
              {unticked} {unticked === 1 ? "set isn't" : "sets aren't"} ticked. Log {unticked === 1 ? "it" : "them"} with the values shown, or finish without{" "}
              {unticked === 1 ? "it" : "them"}.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="secondary" className="bg-card hover:bg-surface-3" onClick={logUnticked} disabled={pending}>
                Log {unticked === 1 ? "it" : "them"}
              </Button>
              <Button variant="outline" onClick={() => setUnticked(0)} disabled={pending}>
                Leave out
              </Button>
            </div>
          </div>
        )}
        <label className="grid gap-1.5 text-sm font-medium">
          Title
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} className="font-normal" />
        </label>
        <PlaceField value={place} onChange={setPlace} recent={recentPlaces} error={placeError} />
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
        </label>
        {error && (
          <p role="alert" className="text-sm font-medium text-danger-text">
            {error}
          </p>
        )}
        <Button size="xl" onClick={finish} disabled={pending}>
          {pending ? "Saving…" : "Finish workout"}
        </Button>
        {confirmingDiscard ? (
          <div role="alertdialog" aria-labelledby="discard-q" className="grid gap-3 rounded-xl bg-danger-soft p-3.5">
            <p id="discard-q" className="text-sm font-medium">
              Discard this workout and all its sets? This can&apos;t be undone.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Button variant="outline" onClick={() => setConfirmingDiscard(false)} disabled={pending}>
                Keep workout
              </Button>
              <Button variant="destructive-solid" onClick={discard} disabled={pending}>
                {pending ? "Discarding…" : "Yes, discard"}
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="ghost" className="text-danger-text hover:bg-danger-soft" onClick={() => setConfirmingDiscard(true)} disabled={pending}>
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
          others={exercises
            .filter((e): e is LoggerExercise & { id: string } => e.id !== null && e.id !== menuEx.id)
            .map((e) => ({ id: e.id, name: e.name, group: e.supersetGroup, label: e.supersetGroup !== null ? `Superset ${groups.get(e.supersetGroup)}` : null }))}
          settingsShowRpe={settings.showRpe}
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
        equipmentFilter={picker?.mode === "replace"}
      />

      <RestTimer
        rest={rest}
        sound={settings.sound}
        vibration={settings.vibration}
        alertPush={settings.restAlertPush}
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
