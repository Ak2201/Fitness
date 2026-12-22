"use client";

import { Check, ChevronRight, CloudOff, Disc3, Flame, Link2, MoreHorizontal, Pause, Pin, Play, Plus, Timer, Trash2, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { addWarmupSets, deleteSet } from "@/app/(app)/workout/actions";
import { setKey, type QueuedSet } from "@/lib/offline/outbox";
import { primeBeep } from "@/lib/workouts/beep";
import { formatRest } from "@/lib/training/format";
import { DEFAULT_UNITS, displayWeight, distanceInputToM, formatDuration, formatNumber, parseDuration, weightInputToKg, type Units } from "@/lib/units";
import { isZeroRepSet, showRpeColumn, stopwatchSeconds } from "@/lib/workouts/liveLogger";
import { markRecords, RECORD_LABELS, type SetType } from "@/lib/workouts/records";
import { DEFAULT_WORKOUT_SETTINGS, restAfterSet, type WorkoutSettings } from "@/lib/workouts/settings";
import { distanceColumn, distanceInputText, formatSet, TRACKING_FIELDS, weightColumn, type SetValues, type TrackingType } from "@/lib/workouts/tracking";
import type { LoggerExercise } from "@/lib/workouts/viewModel";
import { warmupSets, type WarmupSet } from "@/lib/workouts/warmup";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ExerciseMenuView } from "./ExerciseActions";
import { useOutbox } from "./Outbox";
import { useShowRpe } from "./rpePref";
import { PlateauHint } from "./PlateauHint";
import { PlatesSheet } from "./PlatesSheet";
import { useWarmupOptions } from "./PlateSettings";
import { Sheet } from "./Sheet";
// Phase 16: animated "How to" demo.
import { ExerciseHowTo } from "@/components/exercise-demo/ExerciseHowTo";
import { KeypadCell } from "./keypad/Keypad";

/** One set row. Text fields hold what's on screen (in the user's units); targets are stored values (kg, m, s). */
export interface Row {
  key: string;
  setNumber: number;
  setType: SetType;
  weight: string;
  reps: string;
  duration: string;
  distance: string;
  rpe: string;
  targetWeight: number | null;
  targetReps: number | null;
  targetDuration: number | null;
  targetDistance: number | null;
  savedId: string | null;
  dirty: boolean;
  error: string | null;
  saving: boolean;
  justSaved: boolean;
  /** Waiting for "Log 0 reps?" to be answered. */
  confirmZero?: boolean;
}

/** savedId for a set that's kept on the phone until there's signal. */
export const QUEUED = "queued";

export interface LoggedSet extends SetValues {
  setType: SetType;
  trackingType: TrackingType;
}

const BARBELL = new Set(["barbell", "smith_machine", "trap_bar"]);
const TYPE_LABEL: Record<SetType, string> = {
  warmup: "W",
  normal: "",
  drop: "D",
  failure: "F",
};
const TYPE_NAME: Record<SetType, string> = {
  warmup: "Warm-up",
  normal: "Normal",
  drop: "Drop set",
  failure: "Failure",
};
const TYPE_COLOR: Record<SetType, string> = {
  warmup: "text-warning-text",
  normal: "",
  drop: "text-info-text",
  failure: "text-danger-text",
};

const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const num = (s: string) => (s.trim() === "" || !Number.isFinite(Number(s)) ? null : Number(s));

/** Converts between stored values (kg, m, s) and the text shown in a row (user's units). */
function codec(type: TrackingType, units: Units) {
  const f = TRACKING_FIELDS[type];
  const scale = f.distance ?? "long";
  return {
    weightText: (kg: number | null | undefined) => (kg === null || kg === undefined ? "" : formatNumber(displayWeight(kg, units.weight))),
    durationText: (s: number | null | undefined) => (s === null || s === undefined ? "" : formatDuration(s)),
    distanceText: (m: number | null | undefined) => distanceInputText(m ?? null, type, units),
    weightKg: (text: string) => {
      const n = num(text);
      return n === null ? null : weightInputToKg(n, units.weight);
    },
    distanceM: (text: string) => {
      const n = num(text);
      return n === null ? null : distanceInputToM(n, units.distance, scale);
    },
  };
}

function blankRow(setNumber: number): Row {
  return {
    key: `s${setNumber}`,
    setNumber,
    setType: "normal",
    weight: "",
    reps: "",
    duration: "",
    distance: "",
    rpe: "",
    targetWeight: null,
    targetReps: null,
    targetDuration: null,
    targetDistance: null,
    savedId: null,
    dirty: false,
    error: null,
    saving: false,
    justSaved: false,
  };
}

/**
 * Rows to show at first: saved sets, then the planned sets not logged yet. When editing a finished
 * workout only what was logged is shown (an exercise with nothing logged gets its planned rows).
 */
function initialRows(ex: LoggerExercise, units: Units, queued: readonly QueuedSet[] = [], editing = false): Row[] {
  const c = codec(ex.trackingType, units);
  const withTarget = (row: Row): Row => {
    const t = ex.targets.find((x) => x.setNumber === row.setNumber);
    return {
      ...row,
      targetWeight: t?.weightKg ?? null,
      targetReps: t ? t.reps : (ex.repMax ?? null),
      targetDuration: t?.durationSeconds ?? null,
      targetDistance: t?.distanceM ?? null,
    };
  };
  const rows: Row[] = ex.saved.map((s) => ({
    ...withTarget(blankRow(s.set_number)),
    targetReps: ex.targets.find((x) => x.setNumber === s.set_number)?.reps ?? null,
    setType: s.set_type,
    weight: c.weightText(s.weight_kg),
    reps: s.reps === null ? "" : String(s.reps),
    duration: c.durationText(s.duration_seconds),
    distance: c.distanceText(s.distance_m),
    rpe: s.rpe === null ? "" : String(s.rpe),
    savedId: s.id,
  }));
  const savedNumbers = new Set(rows.map((r) => r.setNumber));
  for (let n = 1; n <= (editing && rows.length > 0 ? 0 : ex.targetSets); n++) {
    if (savedNumbers.has(n)) continue;
    const row = withTarget(blankRow(n));
    const setType = ex.targets.find((x) => x.setNumber === n)?.setType ?? "normal";
    rows.push({ ...row, setType, weight: c.weightText(row.targetWeight) });
  }
  // Sets logged without signal before the page was reloaded: show them as done (they upload later).
  for (const q of queued) {
    const i = q.input;
    const patch = {
      setType: i.setType,
      weight: c.weightText(i.weightKg),
      reps: i.reps === null || i.reps === undefined ? "" : String(i.reps),
      duration: c.durationText(i.durationSeconds),
      distance: c.distanceText(i.distanceM),
      rpe: i.rpe === null ? "" : String(i.rpe),
      savedId: QUEUED,
      dirty: false,
    };
    const at = rows.findIndex((r) => r.setNumber === i.setNumber);
    if (at >= 0) rows[at] = { ...rows[at], ...patch };
    else rows.push({ ...blankRow(i.setNumber), ...patch });
  }
  return rows.sort((a, b) => a.setNumber - b.setNumber);
}

type RowValues = { ok: true; values: SetValues } | { ok: false; error: string };

/** What a row would save: typed values (converted to kg/m/s), falling back to the set's target. */
function rowValues(row: Row, type: TrackingType, units: Units): RowValues {
  const f = TRACKING_FIELDS[type];
  const c = codec(type, units);
  let weightKg: number | null = null;
  if (f.weight) {
    weightKg = c.weightKg(row.weight) ?? row.targetWeight;
    if (weightKg === null) {
      if (f.weight === "load") return { ok: false, error: "Enter a weight" };
      weightKg = 0; // no added weight / no assistance
    }
  }
  let reps: number | null = null;
  if (f.reps) {
    reps = num(row.reps) ?? row.targetReps;
    if (reps === null) return { ok: false, error: "Enter reps" };
  }
  let durationSeconds: number | null = null;
  if (f.duration) {
    if (row.duration.trim()) {
      durationSeconds = parseDuration(row.duration);
      if (durationSeconds === null) return { ok: false, error: "Enter a time like 1:30" };
    } else durationSeconds = row.targetDuration;
  }
  const distanceM = f.distance ? (c.distanceM(row.distance) ?? row.targetDistance) : null;
  if (type === "duration" && !durationSeconds) return { ok: false, error: "Enter a time" };
  if (type === "distance_duration" && !distanceM && !durationSeconds) return { ok: false, error: "Enter a distance or a time" };
  if (type === "weight_distance" && !distanceM) return { ok: false, error: "Enter a distance" };
  return { ok: true, values: { weightKg, reps, durationSeconds, distanceM } };
}

const isDone = (r: Row) => Boolean(r.savedId) && !r.dirty;

export function ExerciseCard({
  ex,
  workoutId,
  onSetSaved,
  onSetsChange,
  onOpenMenu,
  supersetLabel,
  units = DEFAULT_UNITS,
  editing = false,
  registerFlush,
  registerPending,
  settings = DEFAULT_WORKOUT_SETTINGS,
}: {
  ex: LoggerExercise;
  workoutId: string;
  units?: Units;
  /** Workout settings: rest rules, sound, RPE column. */
  settings?: Pick<WorkoutSettings, "defaultRestSeconds" | "warmupRestSeconds" | "restAfterDropSet" | "sound" | "showRpe">;
  /** Editing a finished workout: only logged sets are shown and there's no progression hint. */
  editing?: boolean;
  /** Lets the screen save every changed row at once (edit mode's Save). The function resolves false if a row couldn't be saved. */
  registerFlush?: (slug: string, flush: (() => Promise<boolean>) | null) => void;
  /** Lets the screen ask, when finishing, how many sets aren't ticked yet and tick them all. */
  registerPending?: (slug: string, api: PendingApi | null) => void;
  /** Called after a set is saved; `next` describes this exercise's following set ("set 3 · 60 kg × 8") for the rest timer. */
  onSetSaved: (restSeconds: number, next: string | undefined) => void;
  onSetsChange: (slug: string, sets: LoggedSet[]) => void;
  /** Opens the exercise's options; `view` jumps straight to the rest-time or note panel. */
  onOpenMenu?: (view?: ExerciseMenuView) => void;
  supersetLabel?: string | null;
}) {
  const outbox = useOutbox();
  const type = ex.trackingType;
  const fields = TRACKING_FIELDS[type];
  const c = codec(type, units);
  const [rows, setRows] = useState<Row[]>(() =>
    initialRows(
      ex,
      units,
      outbox.restored.filter((q) => q.input.workoutId === workoutId && q.input.exerciseSlug === ex.slug),
      editing,
    ),
  );
  const keyFor = (row: Row) => setKey({ workoutId, exerciseSlug: ex.slug, setNumber: row.setNumber });
  const [typeFor, setTypeFor] = useState<number | null>(null);
  const [platesFor, setPlatesFor] = useState<number | null>(null);
  const [warmupFor, setWarmupFor] = useState<number | null>(null);
  const [warmupError, setWarmupError] = useState<string | null>(null);
  const [warmupPending, setWarmupPending] = useState(false);
  // Your warm-up steps, plates and bars (More → Workout settings), so the preview matches what the server adds.
  const warmupOptions = useWarmupOptions(units.weight);
  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));

  const done = rows.filter(isDone);
  const doneSets = useMemo(
    () =>
      rows.filter(isDone).flatMap((r) => {
        const v = rowValues(r, type, units);
        return v.ok
          ? [
              {
                key: r.key,
                set: {
                  ...v.values,
                  setType: r.setType,
                  trackingType: type,
                } as LoggedSet,
              },
            ]
          : [];
      }),
    [rows, type, units],
  );
  // Report done sets to the screen's totals only when they actually change (a re-render that rebuilds
  // equal values, e.g. fresh server props, must not start an update loop).
  const reported = useRef<string | null>(null);
  useEffect(() => {
    const sets = doneSets.map((d) => d.set);
    const signature = JSON.stringify(sets);
    if (reported.current === signature) return;
    reported.current = signature;
    onSetsChange(ex.slug, sets);
  }, [doneSets, ex.slug, onSetsChange]);

  // Live personal records: each done set compared with your history and earlier sets today.
  const records = useMemo(() => {
    const marks = markRecords(
      doneSets.map((d) => d.set),
      ex.bests ?? undefined,
      type,
    );
    return new Map(doneSets.map((d, i) => [d.key, marks[i]]));
  }, [doneSets, ex.bests, type]);

  // "Set" column: warm-ups show W; working sets are numbered 1, 2, 3…
  const labels = useMemo(() => {
    let n = 0;
    return rows.map((r) => (r.setType === "warmup" ? "W" : String(++n)));
  }, [rows]);
  const previousFor = (i: number) => {
    const idx = rows.slice(0, i).filter((r) => r.setType !== "warmup").length;
    return rows[i].setType === "warmup" ? undefined : ex.previous[idx];
  };

  /** " · 10 kg × 9" / " · 0:45" for the rest timer. */
  const nextHint = (row: Row) => {
    if (type === "weight_reps") {
      const w = row.weight || c.weightText(row.targetWeight);
      return `${w ? ` · ${w} ${units.weight}` : ""}${row.targetReps ? ` × ${row.targetReps}` : ""}`;
    }
    const target = {
      weightKg: row.targetWeight,
      reps: row.targetReps,
      durationSeconds: row.targetDuration,
      distanceM: row.targetDistance,
    };
    const has = (fields.reps && row.targetReps) || (fields.duration && row.targetDuration) || (fields.distance && row.targetDistance);
    return has ? ` · ${formatSet(type, target, units)}` : "";
  };

  /** Saves row i; resolves false if it couldn't be saved (the row shows why). */
  const save = async (i: number, opts: { quiet?: boolean; allowZero?: boolean } = {}): Promise<boolean> => {
    const row = rows[i];
    const checked = rowValues(row, type, units);
    if (!checked.ok) {
      update(i, { error: checked.error });
      return false;
    }
    const v = checked.values;
    // 0 reps is allowed but never logged silently: the row asks first.
    if (!opts.allowZero && isZeroRepSet(type, v)) {
      update(i, { confirmZero: true, error: null });
      return false;
    }
    if (!editing && settings.sound) primeBeep(); // a tap is the moment browsers allow sound to be unlocked for the rest-timer beep
    update(i, { saving: true, error: null, confirmZero: false });
    const r = await outbox.submit({
      workoutId,
      exerciseSlug: ex.slug,
      position: Math.min(30, ex.position),
      setNumber: row.setNumber,
      weightKg: v.weightKg,
      reps: v.reps,
      durationSeconds: v.durationSeconds,
      distanceM: v.distanceM,
      rpe: row.rpe === "" ? null : Number(row.rpe),
      setType: row.setType,
    });
    if (r.status === "error") {
      update(i, { saving: false, error: r.error });
      return false;
    }
    const savedId = r.status === "queued" ? (x: Row) => (x.savedId && x.savedId !== QUEUED ? x.savedId : QUEUED) : (x: Row) => r.id ?? x.savedId;
    const shown = {
      weight: fields.weight ? c.weightText(v.weightKg) : "",
      reps: v.reps === null ? "" : String(v.reps),
      duration: c.durationText(v.durationSeconds),
      distance: c.distanceText(v.distanceM),
    };
    setRows((all) =>
      all.map((x, j) => {
        if (j === i)
          return {
            ...x,
            ...shown,
            saving: false,
            savedId: savedId(x),
            dirty: false,
            justSaved: true,
          };
        // Carry the weight forward to later untouched sets that have no target of their own (a warm-up's
        // weight only carries to other warm-ups, never to working sets).
        const sameKind = (row.setType === "warmup") === (x.setType === "warmup");
        if (fields.weight && j > i && sameKind && !x.savedId && !x.dirty && x.targetWeight === null) return { ...x, weight: shown.weight };
        return x;
      }),
    );
    if (opts.quiet) return true;
    const nextRow = rows.slice(i + 1).find((x) => !isDone(x));
    // Warm-ups can have their own rest; no rest before a drop set unless the settings ask for it.
    const rest = restAfterSet(row.setType, { restSeconds: ex.restSeconds, warmupRestSeconds: ex.warmupRestSeconds ?? null }, settings, nextRow?.setType);
    onSetSaved(rest, nextRow ? `set ${labels[rows.indexOf(nextRow)]}${nextHint(nextRow)}` : undefined);
    return true;
  };

  // Edit mode's Save: every row changed since it was loaded or ticked is saved, one after another.
  const flushRef = useRef<() => Promise<boolean>>(async () => true);
  useEffect(() => {
    flushRef.current = async () => {
      let ok = true;
      for (let i = 0; i < rows.length; i++) if (rows[i].dirty && !rows[i].saving && !(await save(i))) ok = false;
      return ok;
    };
  });
  useEffect(() => {
    if (!registerFlush) return;
    registerFlush(ex.slug, () => flushRef.current());
    return () => registerFlush(ex.slug, null);
  }, [registerFlush, ex.slug]);

  // Finishing with sets not ticked: the screen asks how many there are and can log them all.
  const pendingRef = useRef<PendingApi>({
    count: () => 0,
    completeAll: async () => true,
    nextSet: () => undefined,
    focusNext: () => false,
  });
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    pendingRef.current = {
      focusNext: () => {
        const el = sectionRef.current?.querySelector<HTMLElement>("[data-next-set]");
        if (!el) return false;
        const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        el.scrollIntoView?.({ block: "center", behavior: reduce ? "auto" : "smooth" });
        el.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true });
        return true;
      },
      nextSet: () => {
        const r = rows.find((x) => !isDone(x) && !x.saving);
        return r ? `set ${labels[rows.indexOf(r)]}${nextHint(r)}` : undefined;
      },
      count: () => rows.filter((r) => !isDone(r) && !r.saving && rowValues(r, type, units).ok).length,
      completeAll: async () => {
        let ok = true;
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          if (!isDone(r) && !r.saving && rowValues(r, type, units).ok && !(await save(i, { quiet: true }))) ok = false;
        }
        return ok;
      },
    };
  });
  useEffect(() => {
    if (!registerPending) return;
    registerPending(ex.slug, {
      count: () => pendingRef.current.count(),
      completeAll: () => pendingRef.current.completeAll(),
      nextSet: () => pendingRef.current.nextSet(),
      focusNext: () => pendingRef.current.focusNext(),
    });
    return () => registerPending(ex.slug, null);
  }, [registerPending, ex.slug]);

  /** Unticks a logged set: it leaves the log (here and on the server) but its values stay in the row. */
  const uncheck = async (i: number) => {
    const row = rows[i];
    const queued = await outbox.discard(keyFor(row));
    const serverId = row.savedId && row.savedId !== QUEUED ? row.savedId : queued.id;
    if (serverId) {
      try {
        const r = await deleteSet({ id: serverId });
        if (!r.ok) return update(i, { error: r.error });
      } catch {
        return update(i, {
          error: "Unticking a set that's already uploaded needs a connection. Try again when you have signal.",
        });
      }
    }
    update(i, { savedId: null, dirty: false, error: null, justSaved: false });
  };

  /** Copies last time's values into a row (tap on the Previous column). */
  const copyPrevious = (i: number, prev: SetValues) => {
    const f = TRACKING_FIELDS[type];
    update(i, {
      ...(f.weight && prev.weightKg !== null ? { weight: c.weightText(prev.weightKg) } : {}),
      ...(f.reps && prev.reps !== null ? { reps: String(prev.reps) } : {}),
      ...(f.duration && prev.durationSeconds !== null ? { duration: c.durationText(prev.durationSeconds) } : {}),
      ...(f.distance && prev.distanceM !== null ? { distance: c.distanceText(prev.distanceM) } : {}),
      dirty: Boolean(rows[i].savedId) || rows[i].dirty,
      error: null,
    });
  };

  const remove = async (i: number) => {
    const row = rows[i];
    // A copy waiting on the phone must go too, or it would upload later and bring the set back.
    const queued = await outbox.discard(keyFor(row));
    const serverId = row.savedId && row.savedId !== QUEUED ? row.savedId : queued.id;
    if (serverId) {
      try {
        const r = await deleteSet({ id: serverId });
        if (!r.ok) return update(i, { error: r.error });
      } catch {
        return update(i, {
          error: "Removing a set that's already uploaded needs a connection. Try again when you have signal.",
        });
      }
    }
    setRows((all) => all.filter((_, j) => j !== i));
  };

  const addSet = () =>
    setRows((all) => {
      const last = all.at(-1);
      const nextNumber = Math.max(0, ...all.map((r) => r.setNumber)) + 1;
      if (nextNumber > 20) return all;
      return [
        ...all,
        {
          ...blankRow(nextNumber),
          setType: last?.setType === "warmup" ? "warmup" : "normal",
          weight: last?.weight ?? "",
          reps: last?.reps ?? "",
          duration: last?.duration ?? "",
          distance: last?.distance ?? "",
          targetWeight: last?.targetWeight ?? null,
          targetReps: last?.targetReps ?? ex.repMax ?? null,
          targetDuration: last?.targetDuration ?? null,
          targetDistance: last?.targetDistance ?? null,
        },
      ];
    });

  const changeType = (i: number, t: SetType) => {
    update(i, { setType: t, dirty: Boolean(rows[i].savedId) || rows[i].dirty });
    setTypeFor(null);
  };

  // Warm-ups go in front of the planned sets, so only before anything is logged for this exercise.
  const workingWeight = (() => {
    const r = rows.find((x) => x.setType !== "warmup");
    return r ? (c.weightKg(r.weight) ?? r.targetWeight) : null;
  })();
  const canWarmUp =
    !editing &&
    type === "weight_reps" &&
    ex.id !== null &&
    rows.every((r) => !r.savedId && r.setType !== "warmup") &&
    workingWeight !== null &&
    workingWeight > 0;
  const addWarmups = async () => {
    if (warmupFor === null || !ex.id) return;
    setWarmupPending(true);
    setWarmupError(null);
    let r: Awaited<ReturnType<typeof addWarmupSets>>;
    try {
      r = await addWarmupSets({ id: ex.id, workingKg: warmupFor });
    } catch {
      r = {
        ok: false,
        error: "Adding warm-ups needs a connection. Try again when you have signal.",
      };
    }
    setWarmupPending(false);
    if (!r.ok) return setWarmupError(r.error);
    const sets: WarmupSet[] = r.sets;
    const n = sets.length;
    setRows((all) => [
      ...sets.map((w, i) => ({
        ...blankRow(i + 1),
        setType: "warmup" as const,
        weight: c.weightText(w.weightKg),
        targetWeight: w.weightKg,
        targetReps: w.reps,
      })),
      ...all.map((x) => ({
        ...x,
        setNumber: x.setNumber + n,
        key: `s${x.setNumber + n}`,
      })),
    ]);
    setWarmupFor(null);
  };

  const plateWeight = (() => {
    if (type !== "weight_reps") return null;
    const r = rows.find((x) => !isDone(x)) ?? rows.at(-1);
    return r ? (c.weightKg(r.weight) ?? r.targetWeight) : null;
  })();
  // Input columns for this tracking type, in order.
  const inputs: InputKind[] = [
    ...(fields.weight ? (["weight"] as const) : []),
    ...(fields.reps ? (["reps"] as const) : []),
    ...(fields.distance ? (["distance"] as const) : []),
    ...(fields.duration ? (["duration"] as const) : []),
  ];
  const showRpe = showRpeColumn(useShowRpe(), settings.showRpe, rows.some((r) => r.rpe !== ""));
  // Timed sets get a stopwatch next to the time field (live workout only).
  const stopwatch = Boolean(fields.duration) && !editing;
  const grid = gridFor(inputs.length, showRpe, stopwatch);
  const header: Record<InputKind, string> = {
    weight: weightColumn(type, units),
    reps: "Reps",
    distance: distanceColumn(type, units) ?? "",
    duration: "Time",
  };
  const complete = rows.length > 0 && done.length === rows.length;
  const plannedWorking = Math.max(0, ex.targetSets - ex.targets.filter((t) => t.setType === "warmup").length);
  const Trend = ex.reason === "reset_after_stall" || ex.reason === "deload" ? TrendingDown : TrendingUp;
  const target =
    fields.reps && ex.repMin !== null ? `${plannedWorking} × ${ex.repMin}–${ex.repMax}` : `${plannedWorking} ${plannedWorking === 1 ? "set" : "sets"}`;
  const iconButton =
    "relative grid size-9 place-items-center rounded-full text-muted-foreground transition-colors duration-(--dur-fast) after:absolute after:-inset-1 hover:bg-surface-2 hover:text-foreground";
  const nextIndex = editing ? -1 : rows.findIndex((r) => !isDone(r));

  return (
    <section ref={sectionRef} aria-labelledby={`ex-${ex.slug}`} className={cn("border-b-8 border-b-surface-2 bg-background pt-4 pb-3", supersetLabel && "border-l-4 border-l-info-text")}>
      <header className="px-4 pb-2">
        {supersetLabel && (
          <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-info-text">
            <Link2 className="size-3.5" aria-hidden /> {supersetLabel}
          </p>
        )}
        <div className="flex items-center gap-3">
          <span
            aria-hidden
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 text-xs font-semibold text-muted-foreground transition-colors duration-(--dur-base)",
              complete && "bg-success text-brand-foreground",
            )}
          >
            {complete ? <Check className="size-5" strokeWidth={3} /> : initials(ex.name)}
          </span>
          <h2 id={`ex-${ex.slug}`} className="min-w-0 flex-1 text-base leading-tight font-semibold text-foreground">
            <Link href={`/workout/exercises/${ex.slug}`} className="rounded-sm hover:underline">
              {ex.name}
              <ChevronRight className="ml-0.5 inline size-3.5 align-[-2px] text-subtle" aria-hidden />
            </Link>
          </h2>
          <div className="flex shrink-0 items-center gap-1">
            {/* Phase 16: how-to demo sheet */}
            {!editing && <ExerciseHowTo slug={ex.slug} name={ex.name} equipment={ex.equipment} pattern={ex.pattern} trackingType={ex.trackingType} className={iconButton} />}
            {canWarmUp && (
              <button
                type="button"
                onClick={() => {
                  setWarmupError(null);
                  setWarmupFor(workingWeight);
                }}
                className={iconButton}
                aria-label={`Add warm-up sets for ${ex.name}`}
              >
                <Flame className="size-5" aria-hidden />
              </button>
            )}
            {BARBELL.has(ex.equipment) && plateWeight !== null && plateWeight > 0 && (
              <button
                type="button"
                onClick={() => setPlatesFor(plateWeight)}
                className={iconButton}
                aria-label={`Plate calculator for ${c.weightText(plateWeight)} ${units.weight}`}
              >
                <Disc3 className="size-5" aria-hidden />
              </button>
            )}
            {onOpenMenu && (
              <button type="button" onClick={() => onOpenMenu()} className={iconButton} aria-label={`${ex.name} options`}>
                <MoreHorizontal className="size-5" aria-hidden />
              </button>
            )}
          </div>
        </div>

        {ex.pinnedNote &&
          (onOpenMenu ? (
            <button
              type="button"
              onClick={() => onOpenMenu("note")}
              className="mt-1.5 flex min-h-10 w-full items-start gap-1.5 rounded-md bg-surface-2 px-2.5 py-2 text-left text-sm text-foreground"
              aria-label={`Pinned note: ${ex.pinnedNote}. Edit notes`}
            >
              <Pin className="mt-0.5 size-3.5 shrink-0 text-brand-text" aria-hidden />
              <span className="min-w-0 break-words">{ex.pinnedNote}</span>
            </button>
          ) : (
            <p className="mt-1.5 flex items-start gap-1.5 rounded-md bg-surface-2 px-2.5 py-2 text-sm">
              <Pin className="mt-0.5 size-3.5 shrink-0 text-brand-text" aria-label="Pinned note" />
              <span className="min-w-0 break-words">{ex.pinnedNote}</span>
            </p>
          ))}
        {onOpenMenu ? (
          <button
            type="button"
            onClick={() => onOpenMenu("note")}
            className={cn("mt-1 block h-10 w-full truncate rounded-sm text-left text-sm", ex.notes ? "text-foreground" : "text-muted-foreground")}
          >
            {ex.notes ?? "Add notes here…"}
          </button>
        ) : (
          ex.notes && <p className="mt-2 text-sm">{ex.notes}</p>
        )}

        <div className="mt-1.5 flex min-h-7 items-center gap-3 text-[13px] leading-[18px]">
          {onOpenMenu ? (
            <button type="button" onClick={() => onOpenMenu("rest")} className="relative flex h-7 shrink-0 items-center gap-1.5 rounded-md bg-brand-soft px-2 font-medium text-brand-text tabular-nums transition-transform duration-(--dur-fast) after:absolute after:-inset-x-1 after:-inset-y-2 active:scale-[0.98]"
            >
              <Timer className="size-3.5" aria-hidden /> Rest: {ex.restSeconds === 0 ? "Off" : formatRest(ex.restSeconds)}
              {ex.warmupRestSeconds != null && <span className="font-normal"> · W {formatRest(ex.warmupRestSeconds)}</span>}
            </button>
          ) : (
            <span className="flex shrink-0 items-center gap-1.5 text-muted-foreground tabular-nums">
              <Timer className="size-3.5" aria-hidden /> Rest: {ex.restSeconds === 0 ? "Off" : formatRest(ex.restSeconds)}
            </span>
          )}
          <span className="min-w-0 truncate text-muted-foreground tabular-nums">
            {target}
            {ex.lastDate && ` · last ${fmtDate(ex.lastDate)}`}
          </span>
          <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">
            {done.length}/{rows.length}
          </span>
        </div>
        {ex.explanation && !editing && (
          <p className="mt-1.5 flex items-start gap-1.5 text-[13px] leading-[18px] text-muted-foreground">
            <Trend className="mt-px size-4 shrink-0 text-brand-text" aria-hidden /> <span>{ex.explanation}</span>
          </p>
        )}
        {/* Phase 16: plateau hint (live workout only; hints come from the log page). */}
        {!editing && <PlateauHint slug={ex.slug} />}
      </header>

      <div>
        <div className={cn(grid, "type-overline items-center px-4 pt-1 pb-1.5 text-muted-foreground")}>
          <span className="text-center">Set</span>
          <span className="truncate">Previous</span>
          {inputs.map((k) => (
            <span key={k} className="text-center">
              {header[k]}
            </span>
          ))}
          {stopwatch && (
            <span className="flex justify-center" aria-label="Stopwatch">
              <Timer className="size-3.5" aria-hidden />
            </span>
          )}
          {showRpe && <span className="text-center">RPE</span>}
          <span className="flex justify-center" aria-label="Done">
            <Check className="size-3.5" strokeWidth={3} aria-hidden />
          </span>
        </div>
        {rows.map((row, i) => (
          <SetRow
            key={row.key}
            row={row}
            label={labels[i]}
            previous={previousFor(i)}
            exName={ex.name}
            type={type}
            units={units}
            inputs={inputs}
            grid={grid}
            showRpe={showRpe}
            stopwatch={stopwatch}
            next={i === nextIndex}
            records={records.get(row.key) ?? []}
            waiting={row.savedId === QUEUED && !row.dirty && outbox.isQueued(keyFor(row))}
            onChange={(patch) => update(i, { ...patch, dirty: true, error: null, confirmZero: false })}
            onSave={() => (!editing && isDone(row) ? uncheck(i) : save(i))}
            onConfirmZero={(yes) => (yes ? void save(i, { allowZero: true }) : update(i, { confirmZero: false }))}
            onCopyPrevious={(p) => copyPrevious(i, p)}
            onType={() => setTypeFor(i)}
            onRemove={() => remove(i)}
            onAnimationEnd={() => update(i, { justSaved: false })}
          />
        ))}
        <div className="px-4 pt-2">
          <Button type="button" variant="secondary" className="w-full" onClick={addSet}>
            <Plus aria-hidden /> Add set
          </Button>
        </div>
      </div>

      <Sheet open={typeFor !== null} onClose={() => setTypeFor(null)} title={`Set ${typeFor !== null ? labels[typeFor] : ""}`} description={ex.name}>
        <div className="grid gap-2" role="group" aria-label="Set type">
          {(["warmup", "normal", "drop", "failure"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => typeFor !== null && changeType(typeFor, t)}
              aria-pressed={typeFor !== null && rows[typeFor]?.setType === t}
              className={cn(
                "flex h-12 items-center gap-3 rounded-xl border px-4 text-left text-[15px] font-medium transition-colors duration-(--dur-fast) active:scale-[0.98]",
                typeFor !== null && rows[typeFor]?.setType === t ? "border-brand bg-brand-soft" : "border-border-strong/40 bg-card hover:bg-surface-2",
              )}
            >
              <span className={cn("w-5 text-center font-bold", TYPE_COLOR[t])}>{TYPE_LABEL[t] || "1"}</span>
              <span className="flex-1">{TYPE_NAME[t]}</span>
              {typeFor !== null && rows[typeFor]?.setType === t && <Check className="size-4 text-brand-text" aria-hidden />}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              if (typeFor !== null) remove(typeFor);
              setTypeFor(null);
            }}
            className="mt-2 flex h-12 items-center gap-3 rounded-xl px-4 text-[15px] font-medium text-danger-text transition-colors duration-(--dur-fast) hover:bg-danger-soft"
          >
            <Trash2 className="size-5" aria-hidden /> Remove set
          </button>
        </div>
      </Sheet>
      <Sheet open={warmupFor !== null} onClose={() => setWarmupFor(null)} title="Warm-up sets" description={ex.name}>
        {warmupFor !== null && (
          <WarmupPreview
            workingKg={warmupFor}
            sets={warmupSets(warmupFor, {
              ...warmupOptions,
              unit: units.weight,
              equipment: ex.equipment,
            })}
            units={units}
          />
        )}
        {warmupError && (
          <p role="alert" className="text-sm font-medium text-danger-text">
            {warmupError}
          </p>
        )}
        <Button
          type="button"
          size="lg"
          onClick={addWarmups}
          disabled={
            warmupPending ||
            (warmupFor !== null &&
              warmupSets(warmupFor, {
                ...warmupOptions,
                unit: units.weight,
                equipment: ex.equipment,
              }).length === 0)
          }
        >
          {warmupPending ? "Adding…" : "Add warm-up sets"}
        </Button>
      </Sheet>
      {platesFor !== null && <PlatesSheet open onClose={() => setPlatesFor(null)} weightKg={platesFor} unit={units.weight} />}
    </section>
  );
}

/** The warm-ups that would be added for a working weight (the server works them out again when adding). */
function WarmupPreview({ workingKg, sets, units }: { workingKg: number; sets: WarmupSet[]; units: Units }) {
  const w = (kg: number) => `${formatNumber(displayWeight(kg, units.weight))} ${units.weight}`;
  if (sets.length === 0) return <p className="text-sm">{w(workingKg)} is light enough to start without warm-up sets.</p>;
  return (
    <div className="grid gap-2">
      <p className="text-sm text-muted-foreground">
        For a working weight of <span className="font-medium text-foreground">{w(workingKg)}</span>, rounded to weights you can load:
      </p>
      <ol className="divide-y divide-border/70 rounded-xl bg-surface-2 text-sm tabular-nums">
        {sets.map((s, i) => (
          <li key={i} className="flex items-center gap-3 px-3 py-2.5">
            <span className="w-5 font-bold text-warning-text">W</span>
            <span className="flex-1">
              {w(s.weightKg)} × {s.reps}
            </span>
            <span className="text-muted-foreground">
              {Math.round((displayWeight(s.weightKg, units.weight) / displayWeight(workingKg, units.weight)) * 100)}%
            </span>
          </li>
        ))}
      </ol>
      <p className="text-[13px] leading-[18px] text-muted-foreground">They go before your working sets and don&apos;t count toward volume or records.</p>
    </div>
  );
}

type InputKind = "weight" | "reps" | "distance" | "duration";
export interface PendingApi {
  count: () => number;
  completeAll: () => Promise<boolean>;
  /** This exercise's first unticked set for the rest timer ("set 2 · 60 kg × 8"), if any. */
  nextSet: () => string | undefined;
  /** Scrolls this exercise's next set into view and focuses its first field (superset auto-scroll); false if none. */
  focusNext: () => boolean;
}
// Fixed columns so "Previous" stays readable on a 375 px phone; RPE only when it's switched on.
const GRIDS = {
  one: "grid grid-cols-[2.5rem_minmax(0,1fr)_6rem_2.75rem] gap-2",
  oneRpe: "grid grid-cols-[2.5rem_minmax(0,1fr)_5.5rem_2.75rem_2.75rem] gap-2",
  two: "grid grid-cols-[2.5rem_minmax(0,1fr)_4.5rem_4rem_2.75rem] gap-2",
  twoRpe: "grid grid-cols-[2.25rem_minmax(0,1fr)_3.75rem_3rem_2.75rem_2.75rem] gap-1.5",
  // Timed sets: one more 2.75rem column for the stopwatch button after the time field.
  oneTimer: "grid grid-cols-[2.5rem_minmax(0,1fr)_5rem_2.75rem_2.75rem] gap-2",
  oneTimerRpe: "grid grid-cols-[2.25rem_minmax(0,1fr)_4.5rem_2.75rem_2.75rem_2.75rem] gap-1.5",
  twoTimer: "grid grid-cols-[2.25rem_minmax(0,1fr)_3.75rem_3.75rem_2.75rem_2.75rem] gap-1.5",
  twoTimerRpe: "grid grid-cols-[2rem_minmax(0,1fr)_3.5rem_3.5rem_2.75rem_2.75rem_2.75rem] gap-1",
};
const gridFor = (inputs: number, rpe: boolean, timer = false) => {
  if (timer) return inputs === 1 ? (rpe ? GRIDS.oneTimerRpe : GRIDS.oneTimer) : rpe ? GRIDS.twoTimerRpe : GRIDS.twoTimer;
  return inputs === 1 ? (rpe ? GRIDS.oneRpe : GRIDS.one) : rpe ? GRIDS.twoRpe : GRIDS.two;
};
/** Two letters for the round badge next to an exercise name ("Barbell Bench Press" → "BB"). */
export function initials(name: string): string {
  const words = name
    .replace(/[()]/g, "")
    .split(/[\s-]+/)
    .filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
}
const FIELD =
  "h-11 w-full min-w-0 rounded-sm border-0 bg-surface-2 px-1 text-center text-base font-semibold text-foreground tabular-nums placeholder:font-medium placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function SetRow({
  row,
  label,
  previous,
  exName,
  type,
  units,
  inputs,
  grid,
  showRpe,
  stopwatch = false,
  next,
  records,
  waiting,
  onChange,
  onSave,
  onConfirmZero,
  onCopyPrevious,
  onType,
  onRemove,
  onAnimationEnd,
}: {
  row: Row;
  /** Saved on the phone, not uploaded yet. */
  waiting: boolean;
  label: string;
  previous: SetValues | undefined;
  exName: string;
  type: TrackingType;
  units: Units;
  inputs: InputKind[];
  grid: string;
  showRpe: boolean;
  /** Show a start/stop stopwatch after the time field that fills it as it counts up. */
  stopwatch?: boolean;
  /** The first set not logged yet: marked with a brand bar so the eye lands on what to do next. */
  next: boolean;
  records: string[];
  onChange: (patch: Partial<Row>) => void;
  onSave: () => void;
  /** Answer to "Log 0 reps?": true logs the set as it is, false goes back to the row. */
  onConfirmZero?: (yes: boolean) => void;
  onCopyPrevious: (previous: SetValues) => void;
  onType: () => void;
  onRemove: () => void;
  onAnimationEnd: () => void;
}) {
  const done = isDone(row);
  const a11y = `${exName} set ${label}`;
  const c = codec(type, units);
  const weightKind = TRACKING_FIELDS[type].weight;
  const placeholders: Record<InputKind, string> = {
    weight: row.targetWeight === null ? (weightKind === "load" ? "" : "0") : c.weightText(row.targetWeight),
    reps: row.targetReps === null ? "" : String(row.targetReps),
    distance: c.distanceText(row.targetDistance),
    duration: row.targetDuration === null ? "0:00" : c.durationText(row.targetDuration),
  };
  const labelFor: Record<InputKind, string> = {
    weight: `${a11y} ${weightKind === "added" ? "added weight" : weightKind === "assist" ? "assistance" : "weight"} in ${units.weight}`,
    reps: `${a11y} reps`,
    distance: `${a11y} distance in ${distanceColumn(type, units)}`,
    duration: `${a11y} time (minutes:seconds)`,
  };

  // Stopwatch for timed sets: the time is worked out from when it started, so it is right again after the phone was locked.
  const [watch, setWatch] = useState<{ startedAt: number; base: number } | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  const running = watch !== null && !done;
  const zeroId = useId();
  useEffect(() => {
    if (!running || !watch) return;
    const id = setInterval(() => onChangeRef.current({ duration: formatDuration(stopwatchSeconds(watch.startedAt, Date.now(), watch.base)) }), 1000);
    return () => clearInterval(id);
  }, [running, watch]);
  const toggleWatch = () => {
    if (running && watch) {
      onChange({ duration: formatDuration(stopwatchSeconds(watch.startedAt, Date.now(), watch.base)) });
      setWatch(null);
    } else setWatch({ startedAt: Date.now(), base: parseDuration(row.duration) ?? 0 });
  };

  // Swipe left to delete (touch/pen only, and not when the gesture starts on a field or button).
  const start = useRef<{ x: number; y: number } | null>(null);
  const [dx, setDx] = useState(0);
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" || (e.target as HTMLElement).closest("input,select,button")) return;
    start.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    const x = e.clientX - start.current.x;
    if (Math.abs(e.clientY - start.current.y) > 24 && Math.abs(x) < 24) {
      start.current = null;
      return setDx(0);
    }
    setDx(Math.min(0, Math.max(-140, x)));
  };
  const onPointerEnd = () => {
    if (start.current && dx < -90) onRemove();
    start.current = null;
    setDx(0);
  };

  return (
    <div className="relative overflow-hidden">
      {/* Only drawn while swiping, so it can never show through a row. */}
      {dx < 0 && (
        <div className="absolute inset-0 flex items-center justify-end bg-danger-soft pr-4 text-danger-text" aria-hidden>
          <Trash2 className="size-5" />
        </div>
      )}
      <div
        data-next-set={next || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        style={{ transform: `translateX(${dx}px)`, touchAction: "pan-y" }}
        className={cn(
          grid,
          "relative items-center px-4 py-1 transition-colors duration-(--dur-base)",
          dx === 0 && "transition-transform duration-(--dur-base)",
          done ? "bg-done" : "bg-background",
          row.justSaved && "animate-row-flash",
        )}
        onAnimationEnd={onAnimationEnd}
      >
        {next && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-brand" aria-hidden />}
        <button
          type="button"
          onClick={onType}
          className={cn("relative h-11 rounded-sm text-sm font-semibold tabular-nums transition-colors duration-(--dur-fast) hover:bg-surface-2", TYPE_COLOR[row.setType])}
          aria-label={`${a11y}: ${TYPE_NAME[row.setType]}. Change set type`}
        >
          {row.setType === "drop" || row.setType === "failure" ? TYPE_LABEL[row.setType] : label}
          {records.length > 0 && (
            <Trophy
              className="animate-trophy absolute top-0 right-0 size-3.5 text-brand-text"
              aria-label={records.map((k) => RECORD_LABELS[k as keyof typeof RECORD_LABELS]).join(", ")}
            />
          )}
          {waiting && (
            <CloudOff
              className="absolute right-0 bottom-0 size-3.5 text-info-text"
              aria-label="Saved on this phone, uploads when you have signal"
            />
          )}
        </button>
        {previous ? (
          <button
            type="button"
            onClick={() => onCopyPrevious(previous)}
            className="h-11 min-w-0 truncate rounded-sm text-left text-sm text-muted-foreground tabular-nums transition-colors duration-(--dur-fast) hover:text-foreground"
            aria-label={`${a11y}: last time ${formatSet(type, previous, units)}. Use these values`}
          >
            {formatSet(type, previous, units, { compact: true })}
          </button>
        ) : (
          <span className="truncate text-sm text-muted-foreground">—</span>
        )}
        {inputs.map((k) => (
          // A plain <input> unless the app keypad is switched on (Phase 16, keypad/Keypad.tsx).
          <KeypadCell
            key={k}
            kind={k}
            unit={units.weight}
            onValue={(text) => onChange({ [k]: text } as Partial<Row>)}
            aria-label={labelFor[k]}
            type={k === "duration" ? "text" : "number"}
            inputMode={k === "reps" ? "numeric" : k === "duration" ? "numeric" : "decimal"}
            step={k === "reps" ? undefined : "any"}
            min={k === "duration" ? undefined : "0"}
            placeholder={placeholders[k]}
            value={row[k]}
            onChange={(e) => onChange({ [k]: e.target.value } as Partial<Row>)}
            className={cn(FIELD, done && "bg-transparent")}
          />
        ))}
        {stopwatch && (
          <button
            type="button"
            onClick={toggleWatch}
            disabled={done || row.saving}
            aria-pressed={running}
            aria-label={running ? `Stop stopwatch for ${a11y}` : `Start stopwatch for ${a11y}`}
            className={cn(
              "grid size-11 place-items-center rounded-lg transition-colors duration-(--dur-fast) disabled:opacity-45",
              running ? "bg-brand-soft text-brand-text" : "bg-surface-2 text-muted-foreground hover:bg-surface-3",
            )}
          >
            {running ? <Pause className="size-5 motion-safe:animate-pulse" aria-hidden /> : <Play className="size-5" aria-hidden />}
          </button>
        )}
        {showRpe && (
          <select
            aria-label={`${a11y} RPE (optional)`}
            value={row.rpe}
            onChange={(e) => onChange({ rpe: e.target.value })}
            className={cn(
              "h-11 w-full min-w-0 appearance-none rounded-sm border-0 bg-surface-2 text-center text-sm font-medium text-foreground tabular-nums focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
              done && "bg-transparent",
            )}
          >
            <option value="">–</option>
            {[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={() => {
            setWatch(null);
            onSave();
          }}
          disabled={row.saving}
          aria-label={done ? `${a11y} saved` : `Save ${a11y}`}
          title={done ? "Tap to untick" : undefined}
          aria-pressed={done}
          className={cn(
            "grid size-11 place-items-center rounded-lg transition-colors duration-(--dur-base) active:scale-[0.96]",
            done ? "bg-success text-brand-foreground" : "bg-surface-2 text-muted-foreground hover:bg-surface-3",
            row.justSaved && "animate-set-pop",
          )}
        >
          <Check className="size-5" strokeWidth={3} aria-hidden />
        </button>
      </div>
      {row.error && (
        <p role="alert" className="bg-background px-4 pt-1 pb-1 text-[13px] leading-[18px] font-medium text-danger-text">
          {row.error}
        </p>
      )}
      {row.confirmZero && onConfirmZero && (
        <div role="alertdialog" aria-labelledby={zeroId} className="mx-4 my-1.5 grid gap-2.5 rounded-xl bg-warning-soft p-3">
          <p id={zeroId} className="text-sm font-medium">
            Log 0 reps? This set will count with no reps done.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" className="bg-card" onClick={() => onConfirmZero(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={() => onConfirmZero(true)}>
              Log 0 reps
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
