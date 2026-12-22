"use client";

import { BookmarkPlus, RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveWorkoutAsRoutine, updateRoutineFromWorkout } from "@/app/(app)/workout/routines/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/select";
import { StatusMessage } from "@/components/ui/status";
import { Sheet } from "../Sheet";

/** Shown after finishing a routine-based workout whose exercises or sets changed. */
export function RoutineUpdatePrompt({ workoutId, routineName, changes }: { workoutId: string; routineName: string; changes: string[] }) {
  const [state, setState] = useState<"ask" | "updated" | "kept">("ask");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (state === "kept") return null;
  if (state === "updated") {
    return (
      <StatusMessage tone="success" role="status" className="rounded-2xl">
        &ldquo;{routineName}&rdquo; now matches this workout.
      </StatusMessage>
    );
  }
  return (
    <section aria-labelledby="update-routine-q" className="grid gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card">
      <h2 id="update-routine-q" className="flex items-center gap-2 text-base font-semibold">
        <RefreshCw className="size-4 shrink-0 text-brand-text" aria-hidden /> Update &ldquo;{routineName}&rdquo;?
      </h2>
      <p className="text-sm text-muted-foreground">This workout was different from the routine:</p>
      <ul className="grid list-disc gap-0.5 pl-5 text-sm">
        {changes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-[13px] leading-[18px] font-medium text-danger-text">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Button
          className="order-last"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const r = await updateRoutineFromWorkout({ workoutId });
              if (r.ok) setState("updated");
              else setError(r.error);
            })
          }
        >
          {pending ? "Updating…" : "Update routine"}
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => setState("kept")}>
          Keep original
        </Button>
      </div>
    </section>
  );
}

/** "Save as routine" from a finished workout. */
export function SaveAsRoutine({ workoutId, defaultName, folders }: { workoutId: string; defaultName: string; folders: readonly { id: string; name: string }[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(defaultName);
  const [folderId, setFolderId] = useState<string>("");
  const [keepValues, setKeepValues] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button variant="outline" size="lg" className="w-full" onClick={() => setOpen(true)}>
        <BookmarkPlus aria-hidden /> Save as routine
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Save as routine" description="The exercises, sets, rest times and supersets you did.">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              setError(null);
              const r = await saveWorkoutAsRoutine({ workoutId, name, folderId: folderId || null, keepValues });
              if (!r.ok) return setError(r.error);
              setOpen(false);
              router.push(`/workout/routines/${r.id}`);
            });
          }}
        >
          <label className="grid gap-1.5 text-sm font-medium">
            Routine name
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required className="font-normal" />
          </label>
          {folders.length > 0 && (
            <label className="grid gap-1.5 text-sm font-medium">
              Folder
              <NativeSelect value={folderId} onChange={(e) => setFolderId(e.target.value)} className="font-normal">
                <option value="">No folder</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </NativeSelect>
            </label>
          )}
          <label className="flex min-h-11 items-start gap-3 text-sm">
            <input type="checkbox" checked={keepValues} onChange={(e) => setKeepValues(e.target.checked)} className="size-5 shrink-0 rounded-[6px] accent-(--brand)" />
            <span>
              Keep today&apos;s weights and reps as fixed targets
              <span className="block text-muted-foreground">Leave off to get a new target from your progress each time.</span>
            </span>
          </label>
          {error && (
            <p role="alert" className="text-[13px] leading-[18px] font-medium text-danger-text">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {pending ? "Saving…" : "Save routine"}
          </Button>
        </form>
      </Sheet>
    </>
  );
}
