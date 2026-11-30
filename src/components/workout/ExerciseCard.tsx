"use client";

import { Check, Plus, Trash2, TrendingUp } from "lucide-react";
import { useState } from "react";
import { deleteSet, saveSet } from "@/app/(app)/workout/actions";
import { Button } from "@/components/ui/button";
import { formatRest } from "@/lib/training/format";
import { formatSets } from "@/lib/workouts/suggest";
import type { LoggerExercise } from "@/lib/workouts/viewModel";
import { cn } from "@/lib/utils";

interface Row {
  setNumber: number;
  weight: string;
  reps: string;
  rpe: string;
  savedId: string | null;
  dirty: boolean;
  error: string | null;
  saving: boolean;
}

const fmtDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function initialRows(ex: LoggerExercise): Row[] {
  const rows: Row[] = ex.saved.map((s) => ({
    setNumber: s.set_number,
    weight: String(s.weight_kg),
    reps: String(s.reps),
    rpe: s.rpe === null ? "" : String(s.rpe),
    savedId: s.id,
    dirty: false,
    error: null,
    saving: false,
  }));
  const prefill = ex.suggestion.weightKg ?? (ex.lastTime ? Math.max(...ex.lastTime.sets.map((s) => s.weightKg)) : null);
  for (let n = rows.length + 1; n <= ex.targetSets; n++) {
    rows.push({ setNumber: n, weight: prefill === null ? "" : String(prefill), reps: "", rpe: "", savedId: null, dirty: false, error: null, saving: false });
  }
  return rows;
}

function suggestionText(ex: LoggerExercise): string {
  const s = ex.suggestion;
  if (s.reason === "increase" && s.weightKg !== null) return `Try ${s.weightKg} kg: +${ex.incrementKg} kg because you hit ${ex.repMax} reps on every set last time.`;
  if (s.reason === "repeat" && s.weightKg !== null) return `Stay at ${s.weightKg} kg until you reach ${ex.repMax} reps on every set.`;
  return ex.repMax
    ? `First time: pick a weight you could lift about ${ex.repMax + 2} times, and stop at ${ex.repMax}.`
    : "Log the weight and reps you did.";
}

export function ExerciseCard({ ex, workoutId, onSetSaved }: { ex: LoggerExercise; workoutId: string; onSetSaved: (restSeconds: number) => void }) {
  const [rows, setRows] = useState<Row[]>(() => initialRows(ex));
  const update = (i: number, patch: Partial<Row>) => setRows((r) => r.map((row, j) => (j === i ? { ...row, ...patch } : row)));

  const save = async (i: number) => {
    const row = rows[i];
    update(i, { saving: true, error: null });
    const r = await saveSet({
      workoutId,
      exerciseSlug: ex.slug,
      position: ex.position,
      setNumber: row.setNumber,
      weightKg: row.weight.trim() === "" ? undefined : Number(row.weight),
      reps: row.reps.trim() === "" ? undefined : Number(row.reps),
      rpe: row.rpe === "" ? null : Number(row.rpe),
      isWarmup: false,
      targetRepMin: ex.repMin,
      targetRepMax: ex.repMax,
    });
    if (r.ok) {
      update(i, { saving: false, savedId: r.id ?? row.savedId, dirty: false });
      // Carry the weight forward to the next empty set.
      setRows((all) => all.map((x, j) => (j === i + 1 && !x.savedId && !x.dirty ? { ...x, weight: row.weight } : x)));
      onSetSaved(ex.restSeconds);
    } else update(i, { saving: false, error: r.error });
  };

  const remove = async (i: number) => {
    const row = rows[i];
    if (row.savedId) {
      const r = await deleteSet({ id: row.savedId });
      if (!r.ok) return update(i, { error: r.error });
    }
    setRows((all) => all.filter((_, j) => j !== i));
  };

  const addSet = () =>
    setRows((all) => {
      const last = all.at(-1);
      const nextNumber = Math.max(0, ...all.map((r) => r.setNumber)) + 1;
      return [...all, { setNumber: nextNumber, weight: last?.weight ?? "", reps: "", rpe: "", savedId: null, dirty: false, error: null, saving: false }];
    });

  const doneCount = rows.filter((r) => r.savedId && !r.dirty).length;

  return (
    <section aria-labelledby={`ex-${ex.slug}`} className="rounded-xl border bg-card">
      <header className="border-b px-4 py-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 id={`ex-${ex.slug}`} className="font-semibold">{ex.name}</h2>
          <p className="shrink-0 text-sm tabular-nums text-muted-foreground">
            {doneCount}/{rows.length} sets
          </p>
        </div>
        {ex.repMin !== null && (
          <p className="text-sm text-muted-foreground">
            Target {ex.targetSets} × {ex.repMin}–{ex.repMax} · rest {formatRest(ex.restSeconds)}
          </p>
        )}
        <p className="mt-1 text-sm">
          <span className="text-muted-foreground">Last time: </span>
          {ex.lastTime ? (
            <span className="tabular-nums">
              {formatSets(ex.lastTime.sets)} <span className="text-muted-foreground">· {fmtDate(ex.lastTime.date)}</span>
            </span>
          ) : (
            <span className="text-muted-foreground">nothing yet</span>
          )}
        </p>
        <p className="mt-1 flex items-start gap-1.5 text-sm text-primary">
          <TrendingUp className="mt-0.5 size-4 shrink-0" aria-hidden /> {suggestionText(ex)}
        </p>
      </header>

      <div className="px-2 py-2">
        <div className="grid grid-cols-[2rem_1fr_1fr_4.5rem_2.75rem_2.25rem] items-center gap-1.5 px-2 pb-1 text-xs text-muted-foreground">
          <span>Set</span>
          <span>kg</span>
          <span>Reps</span>
          <span>RPE</span>
          <span className="sr-only">Save</span>
          <span className="sr-only">Remove</span>
        </div>
        {rows.map((row, i) => {
          const saved = Boolean(row.savedId) && !row.dirty;
          const label = `${ex.name} set ${row.setNumber}`;
          return (
            <div key={row.setNumber} className="px-2 py-1">
              <div className={cn("grid grid-cols-[2rem_1fr_1fr_4.5rem_2.75rem_2.25rem] items-center gap-1.5 rounded-lg", saved && "bg-emerald-500/10")}>
                <span className="text-center text-sm font-medium tabular-nums">{row.setNumber}</span>
                <input
                  aria-label={`${label} weight in kg`}
                  type="number"
                  inputMode="decimal"
                  step="any"
                  min="0"
                  value={row.weight}
                  onChange={(e) => update(i, { weight: e.target.value, dirty: true })}
                  className="h-11 w-full rounded-md border border-input bg-background px-2 text-base tabular-nums"
                />
                <input
                  aria-label={`${label} reps`}
                  type="number"
                  inputMode="numeric"
                  min="0"
                  placeholder={ex.repMax ? String(ex.repMax) : ""}
                  value={row.reps}
                  onChange={(e) => update(i, { reps: e.target.value, dirty: true })}
                  className="h-11 w-full rounded-md border border-input bg-background px-2 text-base tabular-nums"
                />
                <select
                  aria-label={`${label} RPE (optional)`}
                  value={row.rpe}
                  onChange={(e) => update(i, { rpe: e.target.value, dirty: true })}
                  className="h-11 w-full rounded-md border border-input bg-background px-1 text-base"
                >
                  <option value="">–</option>
                  {[5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  size="icon-lg"
                  variant={saved ? "default" : "outline"}
                  className={cn("size-11", saved && "bg-emerald-600 hover:bg-emerald-600/90")}
                  onClick={() => save(i)}
                  disabled={row.saving || row.reps.trim() === "" || row.weight.trim() === ""}
                  aria-label={saved ? `${label} saved` : `Save ${label}`}
                  aria-pressed={saved}
                >
                  <Check aria-hidden />
                </Button>
                <Button type="button" size="icon-sm" variant="ghost" onClick={() => remove(i)} aria-label={`Remove ${label}`}>
                  <Trash2 aria-hidden />
                </Button>
              </div>
              {row.error && (
                <p role="alert" className="px-10 pt-1 text-sm text-destructive">
                  {row.error}
                </p>
              )}
            </div>
          );
        })}
        <Button type="button" variant="ghost" size="sm" className="mt-1 ml-2" onClick={addSet}>
          <Plus aria-hidden /> Add set
        </Button>
      </div>
    </section>
  );
}
