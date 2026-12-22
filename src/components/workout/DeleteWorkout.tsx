"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteWorkout } from "@/app/(app)/workout/history/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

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
      <Button variant="ghost" className="justify-self-center text-danger-text hover:bg-danger-soft" onClick={() => setConfirming(true)}>
        <Trash2 aria-hidden /> Delete workout
      </Button>
    );
  }
  return (
    <Card variant="tint" tone="danger" role="alertdialog" aria-labelledby="delete-workout-q" className="gap-3">
      <p id="delete-workout-q" className="text-sm font-medium">
        Delete “{name}” and all its sets? Records and stats will be worked out again without it. This can&apos;t be undone.
      </p>
      {error && (
        <p role="alert" className="text-[13px] leading-[18px] font-medium text-danger-text">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" onClick={() => setConfirming(false)} disabled={pending}>
          Keep it
        </Button>
        <Button variant="destructive-solid" onClick={remove} disabled={pending}>
          {pending ? "Deleting…" : "Yes, delete"}
        </Button>
      </div>
    </Card>
  );
}
