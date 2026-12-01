"use client";

import { ArrowDown, ArrowUp, Copy, FolderInput, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteRoutine, duplicateRoutine, moveRoutine, moveRoutineToFolder } from "@/app/(app)/workout/routines/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Sheet } from "../Sheet";

type View = "menu" | "move" | "delete";
const item = "flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-muted disabled:opacity-50";

/** Options for one routine: edit, duplicate, move to a folder, reorder, delete (with confirmation). */
export function RoutineMenu({
  routine,
  folders,
  isFirst = true,
  isLast = true,
  onClose,
  afterDelete,
}: {
  routine: { id: string; name: string; folderId: string | null };
  folders: readonly { id: string; name: string }[];
  isFirst?: boolean;
  isLast?: boolean;
  onClose: () => void;
  /** Where to go after deleting (stays on the page when not set). */
  afterDelete?: string;
}) {
  const router = useRouter();
  const [view, setView] = useState<View>("menu");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const run = (fn: () => Promise<{ ok: boolean; error?: string; id?: string }>, then?: (id?: string) => void) =>
    start(async () => {
      setError(null);
      const r = await fn();
      if (!r.ok) return setError(r.error ?? "Couldn't save that. Please try again.");
      onClose();
      if (then) then(r.id);
      else router.refresh();
    });

  return (
    <Sheet open onClose={onClose} title={routine.name}>
      {view === "menu" && (
        <div className="grid gap-1">
          <Link href={`/workout/routines/${routine.id}/edit`} className={item}>
            <Pencil className="size-5" aria-hidden /> Edit routine
          </Link>
          <button type="button" className={item} disabled={pending} onClick={() => run(() => duplicateRoutine({ id: routine.id }))}>
            <Copy className="size-5" aria-hidden /> Duplicate
          </button>
          <button type="button" className={item} disabled={pending} onClick={() => setView("move")}>
            <FolderInput className="size-5" aria-hidden /> Move to folder
          </button>
          {!isFirst && (
            <button type="button" className={item} disabled={pending} onClick={() => run(() => moveRoutine({ id: routine.id, direction: "up" }))}>
              <ArrowUp className="size-5" aria-hidden /> Move up
            </button>
          )}
          {!isLast && (
            <button type="button" className={item} disabled={pending} onClick={() => run(() => moveRoutine({ id: routine.id, direction: "down" }))}>
              <ArrowDown className="size-5" aria-hidden /> Move down
            </button>
          )}
          <button type="button" className={cn(item, "text-destructive")} disabled={pending} onClick={() => setView("delete")}>
            <Trash2 className="size-5" aria-hidden /> Delete routine
          </button>
        </div>
      )}
      {view === "move" && (
        <div className="grid gap-1" role="group" aria-label="Choose a folder">
          {[{ id: null as string | null, name: "No folder" }, ...folders].map((f) => (
            <button
              key={f.id ?? "none"}
              type="button"
              className={cn(item, f.id === routine.folderId && "bg-primary/5 text-primary")}
              aria-pressed={f.id === routine.folderId}
              disabled={pending}
              onClick={() => run(() => moveRoutineToFolder({ id: routine.id, folderId: f.id }))}
            >
              {f.name}
            </button>
          ))}
          {folders.length === 0 && <p className="px-3 text-sm text-muted-foreground">Create a folder from the Routines list first.</p>}
        </div>
      )}
      {view === "delete" && (
        <div role="alertdialog" aria-labelledby="delete-routine-q" className="grid gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
          <p id="delete-routine-q" className="text-sm font-medium">
            Delete &ldquo;{routine.name}&rdquo;? Workouts you already logged from it are kept. This can&apos;t be undone.
          </p>
          <div className="flex gap-2">
            <Button
              variant="destructive"
              className="h-10 flex-1"
              disabled={pending}
              onClick={() => run(() => deleteRoutine({ id: routine.id }), afterDelete ? () => router.push(afterDelete) : undefined)}
            >
              {pending ? "Deleting…" : "Yes, delete"}
            </Button>
            <Button variant="outline" className="h-10 flex-1" disabled={pending} onClick={() => setView("menu")}>
              Keep it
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
