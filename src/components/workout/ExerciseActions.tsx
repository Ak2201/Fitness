"use client";

import { ArrowDown, ArrowUp, Gauge, GripVertical, Link2, Link2Off, NotebookPen, Repeat, Timer, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { moveExercise, removeExercise, setRestTime, setSuperset, updateExerciseNote } from "@/app/(app)/workout/actions";
import { Button } from "@/components/ui/button";
import { formatRest } from "@/lib/training/format";
import type { LoggerExercise } from "@/lib/workouts/viewModel";
import { cn } from "@/lib/utils";
import { setShowRpe, useShowRpe } from "./rpePref";
import { Sheet } from "./Sheet";

type View = "menu" | "rest" | "note" | "remove";
export type ExerciseMenuView = "menu" | "rest" | "note";
const REST_CHOICES = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

/** Options for one exercise in a live workout: replace, reorder, superset, rest time, note, remove. */
export function ExerciseActions({
  ex,
  isFirst,
  isLast,
  onClose,
  onReplace,
  onChanged,
  loggedSets = ex.saved.length,
  onRemoved,
  allowReplaceLogged = false,
  onReorder,
  initialView = "menu",
}: {
  /** Open straight on the rest-time or note panel (from the lines under the exercise name). */
  initialView?: ExerciseMenuView;
  /** Opens the drag-to-reorder list for all exercises. */
  onReorder?: () => void;
  ex: LoggerExercise & { id: string };
  /** Sets logged for this exercise, including ones done on this screen and ones waiting to upload. */
  loggedSets?: number;
  onRemoved?: () => void;
  /** Editing a finished workout: logged sets move to the replacement (the server checks it's measured the same way). */
  allowReplaceLogged?: boolean;
  isFirst: boolean;
  isLast: boolean;
  onClose: () => void;
  onReplace: () => void;
  onChanged: () => void;
}) {
  const [view, setView] = useState<View>(initialView);
  const showRpe = useShowRpe();
  const [rest, setRest] = useState(ex.restSeconds);
  const [remember, setRemember] = useState(true);
  const [note, setNote] = useState(ex.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (r.ok) {
        onChanged();
        onClose();
      } else setError(r.error ?? "Couldn't save that. Please try again.");
    });

  const item = "flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-muted disabled:opacity-50";

  return (
    <Sheet open onClose={onClose} title={ex.name}>
      {view === "menu" && (
        <div className="grid gap-1">
          <button type="button" className={item} onClick={onReplace} disabled={loggedSets > 0 && !allowReplaceLogged}>
            <Repeat className="size-5" aria-hidden /> Replace exercise
            {loggedSets > 0 && !allowReplaceLogged && <span className="ml-auto text-xs font-normal text-muted-foreground">sets logged</span>}
          </button>
          <button type="button" className={item} onClick={() => run(() => moveExercise({ id: ex.id, direction: "up" }))} disabled={isFirst || pending}>
            <ArrowUp className="size-5" aria-hidden /> Move up
          </button>
          <button type="button" className={item} onClick={() => run(() => moveExercise({ id: ex.id, direction: "down" }))} disabled={isLast || pending}>
            <ArrowDown className="size-5" aria-hidden /> Move down
          </button>
          {onReorder && (
            <button type="button" className={item} onClick={onReorder} disabled={pending || (isFirst && isLast)}>
              <GripVertical className="size-5" aria-hidden /> Reorder exercises
            </button>
          )}
          {ex.supersetGroup ? (
            <button type="button" className={item} onClick={() => run(() => setSuperset({ id: ex.id, join: false }))} disabled={pending}>
              <Link2Off className="size-5" aria-hidden /> Remove from superset
            </button>
          ) : (
            <button type="button" className={item} onClick={() => run(() => setSuperset({ id: ex.id, join: true }))} disabled={isLast || pending}>
              <Link2 className="size-5" aria-hidden /> Superset with next exercise
            </button>
          )}
          <button type="button" className={item} onClick={() => setView("rest")}>
            <Timer className="size-5" aria-hidden /> Rest timer <span className="ml-auto text-sm font-normal text-muted-foreground">{formatRest(ex.restSeconds)}</span>
          </button>
          <button type="button" className={item} onClick={() => setView("note")}>
            <NotebookPen className="size-5" aria-hidden /> {ex.notes ? "Edit note" : "Add note"}
          </button>
          <label className={cn(item, "cursor-pointer")}>
            <Gauge className="size-5" aria-hidden /> Show RPE column
            <input
              type="checkbox"
              role="switch"
              checked={showRpe}
              onChange={(e) => setShowRpe(e.target.checked)}
              className="ml-auto size-5 accent-[var(--brand)]"
            />
          </label>
          <button type="button" className={cn(item, "text-destructive hover:bg-destructive/5")} onClick={() => setView("remove")}>
            <Trash2 className="size-5" aria-hidden /> Remove exercise
          </button>
        </div>
      )}

      {view === "rest" && (
        <div className="grid gap-3">
          <div className="grid grid-cols-4 gap-2" role="group" aria-label="Rest time">
            {REST_CHOICES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setRest(s)}
                aria-pressed={rest === s}
                className={cn("h-11 rounded-lg border text-sm font-medium tabular-nums", rest === s && "border-primary bg-primary text-primary-foreground")}
              >
                {s === 0 ? "Off" : formatRest(s)}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="size-4" />
            Use this for {ex.name} in future workouts
          </label>
          <Button className="h-11" disabled={pending} onClick={() => run(() => setRestTime({ id: ex.id, restSeconds: rest, remember }))}>
            Save rest time
          </Button>
        </div>
      )}

      {view === "note" && (
        <div className="grid gap-3">
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={300}
            rows={3}
            aria-label="Exercise note"
            placeholder="Seat height 4, pause at the bottom…"
            className="rounded-xl border bg-background px-3 py-2 text-base"
          />
          <Button className="h-11" disabled={pending} onClick={() => run(() => updateExerciseNote({ id: ex.id, notes: note }))}>
            Save note
          </Button>
        </div>
      )}

      {view === "remove" && (
        <div className="grid gap-3">
          <p className="text-sm">
            Remove {ex.name}
            {loggedSets > 0 ? ` and its ${loggedSets} logged ${loggedSets === 1 ? "set" : "sets"}` : ""} from this workout?
          </p>
          <div className="flex gap-2">
            <Button variant="outline" className="h-11 flex-1" onClick={() => setView("menu")}>
              Keep it
            </Button>
            <Button variant="destructive" className="h-11 flex-1" disabled={pending} onClick={() =>
                run(async () => {
                  const r = await removeExercise({ id: ex.id });
                  if (r.ok) onRemoved?.();
                  return r;
                })
              }>
              Yes, remove
            </Button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </Sheet>
  );
}
