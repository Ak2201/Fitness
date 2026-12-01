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

  // Confirmation is shown in the page (browser confirm() pop-ups are blocked in some browsers and
  // embedded views, which made Discard silently do nothing).
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const discard = () =>
    start(async () => {
      setError(null);
      const r = await discardWorkout({ id: workoutId });
      if (r && !r.ok) {
        setError(r.error);
        setConfirmingDiscard(false);
      }
    });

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
      </div>

      <RestTimer
        endsAt={restEndsAt}
        onAdjust={(s) => setRestEndsAt((e) => (e === null ? null : e + s * 1000))}
        onClose={() => setRestEndsAt(null)}
      />
    </div>
  );
}
