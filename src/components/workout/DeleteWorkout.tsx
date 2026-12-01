"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteWorkout } from "@/app/(app)/workout/history/actions";
import { Button } from "@/components/ui/button";

/** "Delete workout" with an in-page confirmation (browser confirm() is blocked in some embedded views). */
export function DeleteWorkout({ workoutId, name }: { workoutId: string; name: string }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const remove = () =>
    start(async () => {
      setError(null);
      try {
        const r = await deleteWorkout({ id: workoutId }); // success redirects to /workout
        if (r && !r.ok) setError(r.error);
      } catch (e) {
        if ((e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw e;
        setError("No connection. Try again when you have signal.");
      }
    });

  if (!confirming) {
    return (
      <Button variant="ghost" className="h-11 text-destructive hover:bg-destructive/5 hover:text-destructive" onClick={() => setConfirming(true)}>
        <Trash2 aria-hidden /> Delete workout
      </Button>
    );
  }
  return (
    <div role="alertdialog" aria-labelledby="delete-workout-q" className="grid gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-3">
      <p id="delete-workout-q" className="text-sm font-medium">
        Delete “{name}” and all its sets? Records and stats will be worked out again without it. This can&apos;t be undone.
      </p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button variant="destructive" className="h-10 flex-1" onClick={remove} disabled={pending}>
          {pending ? "Deleting…" : "Yes, delete"}
        </Button>
        <Button variant="outline" className="h-10 flex-1" onClick={() => setConfirming(false)} disabled={pending}>
          Keep it
        </Button>
      </div>
    </div>
  );
}
