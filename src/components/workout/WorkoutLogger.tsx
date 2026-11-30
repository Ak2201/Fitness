"use client";

import { CircleAlert } from "lucide-react";
import { useState, useTransition } from "react";
import { discardWorkout, finishWorkout } from "@/app/(app)/workout/actions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import type { LoggerExercise } from "@/lib/workouts/viewModel";
import { ExerciseCard } from "./ExerciseCard";
import { RestTimer } from "./RestTimer";

export function WorkoutLogger({ workoutId, isDeload, exercises }: { workoutId: string; isDeload: boolean; exercises: LoggerExercise[] }) {
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const finish = () =>
    start(async () => {
      setError(null);
      const r = await finishWorkout({ workoutId, notes });
      if (r && !r.ok) setError(r.error); // success redirects
    });

  const discard = () => {
    if (!window.confirm("Discard this workout and all its sets?")) return;
    start(async () => {
      const r = await discardWorkout({ id: workoutId });
      if (r && !r.ok) setError(r.error);
    });
  };

  return (
    <div className="grid gap-4 pb-20">
      {isDeload && (
        <Alert>
          <CircleAlert aria-hidden />
          <AlertTitle>Deload week</AlertTitle>
          <AlertDescription>Fewer sets and about 90% of your usual weight, to let your body recover. Back to normal next week.</AlertDescription>
        </Alert>
      )}

      {exercises.map((ex) => (
        <ExerciseCard key={ex.slug} ex={ex} workoutId={workoutId} onSetSaved={(s) => setRestEndsAt(Date.now() + s * 1000)} />
      ))}

      <div className="grid gap-3 rounded-xl border bg-card p-4">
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
        <Button className="h-12" onClick={finish} disabled={pending}>
          {pending ? "Saving…" : "Finish workout"}
        </Button>
        <Button variant="ghost" className="text-destructive" onClick={discard} disabled={pending}>
          Discard workout
        </Button>
      </div>

      <RestTimer
        endsAt={restEndsAt}
        onAdjust={(s) => setRestEndsAt((e) => (e === null ? null : e + s * 1000))}
        onClose={() => setRestEndsAt(null)}
      />
    </div>
  );
}
