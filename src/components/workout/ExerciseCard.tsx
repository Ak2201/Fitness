"use client";

import { Check, CloudOff, Disc3, Link2, MoreHorizontal, Plus, Trash2, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { deleteSet } from "@/app/(app)/workout/actions";
import { setKey, type QueuedSet } from "@/lib/offline/outbox";
import { primeBeep } from "@/lib/workouts/beep";
import { formatRest } from "@/lib/training/format";
import { markRecords, RECORD_LABELS, type SetType } from "@/lib/workouts/records";
import type { LoggerExercise } from "@/lib/workouts/viewModel";
import { cn } from "@/lib/utils";
import { useOutbox } from "./Outbox";
import { PlatesSheet } from "./PlatesSheet";
import { Sheet } from "./Sheet";

export interface Row {
  key: string;
  setNumber: number;
  setType: SetType;
  weight: string;
  reps: string;
  rpe: string;
  targetWeight: number | null;
  targetReps: number | null;
  savedId: string | null;
  dirty: boolean;
  error: string | null;
  saving: boolean;
  justSaved: boolean;
}

/** savedId for a set that's kept on the phone until there's signal. */
export const QUEUED = "queued";

export interface LoggedSet {
  weightKg: number;
  reps: number;
  setType: SetType;
}

const BARBELL = new Set(["barbell", "smith_machine", "trap_bar"]);
const TYPE_LABEL: Record<SetType, string> = { warmup: "W", normal: "", drop: "D", failure: "F" };
const TYPE_NAME: Record<SetType, string> = { warmup: "Warm-up", normal: "Normal", drop: "Drop set", failure: "Failure" };
const TYPE_COLOR: Record<SetType, string> = {
  warmup: "text-amber-600 dark:text-amber-400",
  normal: "",
  drop: "text-violet-600 dark:text-violet-400",
  failure: "text-red-600 dark:text-red-400",
};

const fmtDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const num = (s: string) => (s.trim() === "" ? null : Number(s));

function initialRows(ex: LoggerExercise, queued: readonly QueuedSet[] = []): Row[] {
  const rows: Row[] = ex.saved.map((s) => {
    const t = ex.targets.find((x) => x.setNumber === s.set_number);
    return {
      key: `s${s.set_number}`,
      setNumber: s.set_number,
      setType: s.set_type,
      weight: String(s.weight_kg),
      reps: String(s.reps),
      rpe: s.rpe === null ? "" : String(s.rpe),
      targetWeight: t?.weightKg ?? null,
      targetReps: t?.reps ?? null,
      savedId: s.id,
      dirty: false,
      error: null,
      saving: false,
      justSaved: false,
    };
  });
  const savedNumbers = new Set(rows.map((r) => r.setNumber));
  for (let n = 1; n <= ex.targetSets; n++) {
    if (savedNumbers.has(n)) continue;
    const t = ex.targets.find((x) => x.setNumber === n);
    rows.push({
      key: `s${n}`,
      setNumber: n,
      setType: "normal",
      weight: t?.weightKg === null || t?.weightKg === undefined ? "" : String(t.weightKg),
      reps: "",
      rpe: "",
      targetWeight: t?.weightKg ?? null,
      targetReps: t?.reps ?? (ex.repMax ?? null),
      savedId: null,
      dirty: false,
      error: null,
      saving: false,
      justSaved: false,
    });
  }
  // Sets logged without signal before the page was reloaded: show them as done (they upload later).
  for (const q of queued) {
    const i = q.input;
    const patch = { setType: i.setType, weight: String(i.weightKg), reps: String(i.reps), rpe: i.rpe === null ? "" : String(i.rpe), savedId: QUEUED, dirty: false };
    const at = rows.findIndex((r) => r.setNumber === i.setNumber);
    if (at >= 0) rows[at] = { ...rows[at], ...patch };
    else
      rows.push({
        key: `s${i.setNumber}`,
        setNumber: i.setNumber,
        targetWeight: null,
        targetReps: null,
        error: null,
        saving: false,
        justSaved: false,
        ...patch,
      });
  }
  return rows.sort((a, b) => a.setNumber - b.setNumber);
}

const isDone = (r: Row) => Boolean(r.savedId) && !r.dirty;

export function ExerciseCard({
  ex,
  workoutId,
  onSetSaved,
  onSetsChange,
  onOpenMenu,
  supersetLabel,
}: {
  ex: LoggerExercise;
  workoutId: string;
  /** Called after a set is saved; `next` describes the following set for the rest timer. */
  onSetSaved: (restSeconds: number, next: string | undefined) => void;
  onSetsChange: (slug: string, sets: LoggedSet[]) => void;
  onOpenMenu?: () => void;
  supersetLabel?: string | null;
}) {
  const outbox = useOutbox();
  const [rows, setRows] = useState<Row[]>(() =>
    initialRows(
      ex,
      outbox.restored.filter((q) => q.input.workoutId === workoutId && q.input.exerciseSlug === ex.slug),
    ),
  );
  const keyFor = (row: Row) => setKey({ workoutId, exerciseSlug: ex.slug, setNumber: row.setNumber });
  const [typeFor, setTypeFor] = useState<number | null>(null);
  const [platesFor, setPlatesFor] = useState<number | null>(null);
  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));

  const done = rows.filter(isDone);
  useEffect(() => {
    onSetsChange(
      ex.slug,
      rows.filter(isDone).map((r) => ({ weightKg: Number(r.weight), reps: Number(r.reps), setType: r.setType })),
    );
  }, [rows, ex.slug, onSetsChange]);

  // Live personal records: each done set compared with your history and earlier sets today.
  const records = useMemo(() => {
    const doneRows = rows.filter(isDone);
    const marks = markRecords(
      doneRows.map((r) => ({ weightKg: Number(r.weight), reps: Number(r.reps), setType: r.setType })),
      ex.bests ?? undefined,
    );
    return new Map(doneRows.map((r, i) => [r.key, marks[i]]));
  }, [rows, ex.bests]);

  // "Set" column: warm-ups show W; working sets are numbered 1, 2, 3…
  const labels = useMemo(() => {
    let n = 0;
    return rows.map((r) => (r.setType === "warmup" ? "W" : String(++n)));
  }, [rows]);
  const previousFor = (i: number) => {
    const idx = rows.slice(0, i).filter((r) => r.setType !== "warmup").length;
    return rows[i].setType === "warmup" ? undefined : ex.previous[idx];
  };

  const save = async (i: number) => {
    const row = rows[i];
    const weight = num(row.weight) ?? row.targetWeight;
    const reps = num(row.reps) ?? row.targetReps;
    if (weight === null) return update(i, { error: "Enter a weight" });
    if (reps === null) return update(i, { error: "Enter reps" });
    primeBeep(); // a tap is the moment browsers allow sound to be unlocked for the rest-timer beep
    update(i, { saving: true, error: null });
    const r = await outbox.submit({
      workoutId,
      exerciseSlug: ex.slug,
      position: Math.min(30, ex.position),
      setNumber: row.setNumber,
      weightKg: weight,
      reps,
      rpe: row.rpe === "" ? null : Number(row.rpe),
      setType: row.setType,
    });
    if (r.status === "error") return update(i, { saving: false, error: r.error });
    const savedId = r.status === "queued" ? (x: Row) => (x.savedId && x.savedId !== QUEUED ? x.savedId : QUEUED) : (x: Row) => r.id ?? x.savedId;
    setRows((all) =>
      all.map((x, j) => {
        if (j === i) return { ...x, weight: String(weight), reps: String(reps), saving: false, savedId: savedId(x), dirty: false, justSaved: true };
        // Carry the weight forward to later untouched sets that have no target of their own.
        if (j > i && !x.savedId && !x.dirty && x.targetWeight === null) return { ...x, weight: String(weight) };
        return x;
      }),
    );
    const nextRow = rows.slice(i + 1).find((x) => !isDone(x));
    const next = nextRow
      ? `Next: set ${labels[rows.indexOf(nextRow)]}${nextRow.weight || nextRow.targetWeight !== null ? ` · ${nextRow.weight || nextRow.targetWeight} kg` : ""}${nextRow.targetReps ? ` × ${nextRow.targetReps}` : ""}`
      : undefined;
    onSetSaved(ex.restSeconds, next);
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
        return update(i, { error: "Removing a set that's already uploaded needs a connection. Try again when you have signal." });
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
          key: `s${nextNumber}`,
          setNumber: nextNumber,
          setType: "normal",
          weight: last?.weight ?? "",
          reps: "",
          rpe: "",
          targetWeight: null,
          targetReps: last?.targetReps ?? ex.repMax ?? null,
          savedId: null,
          dirty: false,
          error: null,
          saving: false,
          justSaved: false,
        },
      ];
    });

  const changeType = (i: number, t: SetType) => {
    update(i, { setType: t, dirty: Boolean(rows[i].savedId) || rows[i].dirty });
    setTypeFor(null);
  };

  const plateWeight = (() => {
    const r = rows.find((x) => !isDone(x)) ?? rows.at(-1);
    return r ? (num(r.weight) ?? r.targetWeight) : null;
  })();
  const complete = rows.length > 0 && done.length === rows.length;
  const Trend = ex.reason === "reset_after_stall" || ex.reason === "deload" ? TrendingDown : TrendingUp;

  return (
    <section
      aria-labelledby={`ex-${ex.slug}`}
      className={cn("rounded-2xl border bg-card transition-colors duration-300", complete && "border-emerald-500/50", supersetLabel && "border-l-4 border-l-violet-500")}
    >
      <header className="px-4 pt-3 pb-2">
        {supersetLabel && (
          <p className="mb-1 flex items-center gap-1 text-xs font-semibold text-violet-600 dark:text-violet-400">
            <Link2 className="size-3.5" aria-hidden /> {supersetLabel}
          </p>
        )}
        <div className="flex items-start justify-between gap-2">
          <h2 id={`ex-${ex.slug}`} className="text-base font-semibold text-primary">
            <Link href={`/workout/exercises/${ex.slug}`} className="hover:underline">
              {ex.name}
            </Link>
          </h2>
          <div className="flex shrink-0 items-center gap-1">
            {BARBELL.has(ex.equipment) && plateWeight !== null && plateWeight > 0 && (
              <button
                type="button"
                onClick={() => setPlatesFor(plateWeight)}
                className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                aria-label={`Plate calculator for ${plateWeight} kg`}
              >
                <Disc3 className="size-5" aria-hidden />
              </button>
            )}
            {onOpenMenu && (
              <button type="button" onClick={onOpenMenu} className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted" aria-label={`${ex.name} options`}>
                <MoreHorizontal className="size-5" aria-hidden />
              </button>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {ex.repMin !== null ? `${ex.targetSets} × ${ex.repMin}–${ex.repMax} · ` : ""}rest {formatRest(ex.restSeconds)}
          {ex.lastDate && ` · last ${fmtDate(ex.lastDate)}`}
          <span className="float-right tabular-nums">
            {done.length}/{rows.length}
          </span>
        </p>
        {ex.explanation && (
          <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-primary/5 px-2 py-1.5 text-sm">
            <Trend className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /> <span>{ex.explanation}</span>
          </p>
        )}
        {ex.notes && <p className="mt-1.5 text-sm text-muted-foreground italic">“{ex.notes}”</p>}
      </header>

      <div className="px-2 pb-2">
        <div className="grid grid-cols-[2.25rem_minmax(0,1fr)_4.25rem_3.5rem_3rem_2.75rem] items-center gap-1.5 px-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
          <span className="text-center">Set</span>
          <span>Previous</span>
          <span className="text-center">kg</span>
          <span className="text-center">Reps</span>
          <span className="text-center">RPE</span>
          <span className="sr-only">Done</span>
        </div>
        {rows.map((row, i) => (
          <SetRow
            key={row.key}
            row={row}
            label={labels[i]}
            previous={previousFor(i)}
            exName={ex.name}
            records={records.get(row.key) ?? []}
            waiting={row.savedId === QUEUED && !row.dirty && outbox.isQueued(keyFor(row))}
            onChange={(patch) => update(i, { ...patch, dirty: true, error: null })}
            onSave={() => save(i)}
            onType={() => setTypeFor(i)}
            onRemove={() => remove(i)}
            onAnimationEnd={() => update(i, { justSaved: false })}
          />
        ))}
        <button
          type="button"
          onClick={addSet}
          className="mt-1 flex h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-muted/60 text-sm font-medium transition-colors hover:bg-muted active:scale-[0.99]"
        >
          <Plus className="size-4" aria-hidden /> Add set
        </button>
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
                "flex h-12 items-center gap-3 rounded-xl border px-4 text-left font-medium",
                typeFor !== null && rows[typeFor]?.setType === t && "border-primary bg-primary/5",
              )}
            >
              <span className={cn("w-5 text-center font-bold", TYPE_COLOR[t])}>{TYPE_LABEL[t] || "1"}</span>
              {TYPE_NAME[t]}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              if (typeFor !== null) remove(typeFor);
              setTypeFor(null);
            }}
            className="flex h-12 items-center gap-3 rounded-xl px-4 font-medium text-destructive hover:bg-destructive/5"
          >
            <Trash2 className="size-5" aria-hidden /> Remove set
          </button>
        </div>
      </Sheet>
      {platesFor !== null && <PlatesSheet open onClose={() => setPlatesFor(null)} weightKg={platesFor} />}
    </section>
  );
}

function SetRow({
  row,
  label,
  previous,
  exName,
  records,
  waiting,
  onChange,
  onSave,
  onType,
  onRemove,
  onAnimationEnd,
}: {
  row: Row;
  /** Saved on the phone, not uploaded yet. */
  waiting: boolean;
  label: string;
  previous: { weightKg: number; reps: number } | undefined;
  exName: string;
  records: string[];
  onChange: (patch: Partial<Row>) => void;
  onSave: () => void;
  onType: () => void;
  onRemove: () => void;
  onAnimationEnd: () => void;
}) {
  const done = isDone(row);
  const a11y = `${exName} set ${label}`;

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
    <div className="relative overflow-hidden rounded-lg">
      <div className="absolute inset-0 flex items-center justify-end rounded-lg bg-destructive pr-4 text-white" aria-hidden>
        <Trash2 className="size-5" />
      </div>
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        style={{ transform: `translateX(${dx}px)`, touchAction: "pan-y" }}
        className={cn(
          "relative grid grid-cols-[2.25rem_minmax(0,1fr)_4.25rem_3.5rem_3rem_2.75rem] items-center gap-1.5 bg-card px-2 py-1",
          dx === 0 && "transition-transform duration-200",
          done && "bg-emerald-50 dark:bg-emerald-950/40",
          row.justSaved && "animate-row-flash",
        )}
        onAnimationEnd={onAnimationEnd}
      >
        <button
          type="button"
          onClick={onType}
          className={cn("relative h-9 rounded-md text-sm font-bold tabular-nums hover:bg-muted", TYPE_COLOR[row.setType])}
          aria-label={`${a11y}: ${TYPE_NAME[row.setType]}. Change set type`}
        >
          {row.setType === "drop" || row.setType === "failure" ? TYPE_LABEL[row.setType] : label}
          {records.length > 0 && (
            <Trophy className="animate-trophy absolute -top-1 -right-1 size-3.5 text-amber-500" aria-label={records.map((k) => RECORD_LABELS[k as keyof typeof RECORD_LABELS]).join(", ")} />
          )}
          {waiting && <CloudOff className="absolute -bottom-1 -right-1 size-3.5 text-sky-600 dark:text-sky-400" aria-label="Saved on this phone, uploads when you have signal" />}
        </button>
        <span className="truncate text-sm text-muted-foreground tabular-nums">{previous ? `${previous.weightKg} × ${previous.reps}` : "—"}</span>
        <input
          aria-label={`${a11y} weight in kg`}
          type="number"
          inputMode="decimal"
          step="any"
          min="0"
          placeholder={row.targetWeight === null ? "" : String(row.targetWeight)}
          value={row.weight}
          onChange={(e) => onChange({ weight: e.target.value })}
          className="h-10 w-full rounded-md border border-transparent bg-muted/60 px-1 text-center text-base font-medium tabular-nums focus:border-ring focus:bg-background focus:outline-none"
        />
        <input
          aria-label={`${a11y} reps`}
          type="number"
          inputMode="numeric"
          min="0"
          placeholder={row.targetReps === null ? "" : String(row.targetReps)}
          value={row.reps}
          onChange={(e) => onChange({ reps: e.target.value })}
          className="h-10 w-full rounded-md border border-transparent bg-muted/60 px-1 text-center text-base font-medium tabular-nums placeholder:text-muted-foreground/70 focus:border-ring focus:bg-background focus:outline-none"
        />
        <select
          aria-label={`${a11y} RPE (optional)`}
          value={row.rpe}
          onChange={(e) => onChange({ rpe: e.target.value })}
          className="h-10 w-full appearance-none rounded-md bg-muted/60 text-center text-sm tabular-nums"
        >
          <option value="">–</option>
          {[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={onSave}
          disabled={row.saving}
          aria-label={done ? `${a11y} saved` : `Save ${a11y}`}
          aria-pressed={done}
          className={cn(
            "grid size-10 place-items-center rounded-lg transition-colors duration-200",
            done ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground hover:bg-muted/70",
            row.justSaved && "animate-set-pop",
          )}
        >
          <Check className="size-5" strokeWidth={3} aria-hidden />
        </button>
      </div>
      {row.error && (
        <p role="alert" className="px-11 pt-1 pb-1 text-sm text-destructive">
          {row.error}
        </p>
      )}
    </div>
  );
}
