"use client";

import { ArrowDown, ArrowUp, Check, Copy, FolderInput, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteRoutine, duplicateRoutine, moveRoutine, moveRoutineToFolder } from "@/app/(app)/workout/routines/actions";
import { Button } from "@/components/ui/button";
import { StatusMessage } from "@/components/ui/status";
import { cn } from "@/lib/utils";
import { Sheet } from "../Sheet";

type View = "menu" | "move" | "delete";
const item =
  "flex min-h-14 w-full items-center gap-3 px-4 text-left text-[15px] leading-5 font-medium transition-colors duration-(--dur-fast) hover:bg-surface-2 active:bg-surface-3 focus-visible:outline-offset-[-2px] disabled:opacity-45 [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground";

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
        <div className="-mx-4 grid divide-y divide-border/70">
          <Link href={`/workout/routines/${routine.id}/edit`} className={item}>
            <Pencil aria-hidden /> Edit routine
          </Link>
          <button type="button" className={item} disabled={pending} onClick={() => run(() => duplicateRoutine({ id: routine.id }))}>
            <Copy aria-hidden /> Duplicate
          </button>
          <button type="button" className={item} disabled={pending} onClick={() => setView("move")}>
            <FolderInput aria-hidden /> Move to folder
          </button>
          {!isFirst && (
            <button type="button" className={item} disabled={pending} onClick={() => run(() => moveRoutine({ id: routine.id, direction: "up" }))}>
              <ArrowUp aria-hidden /> Move up
            </button>
          )}
          {!isLast && (
            <button type="button" className={item} disabled={pending} onClick={() => run(() => moveRoutine({ id: routine.id, direction: "down" }))}>
              <ArrowDown aria-hidden /> Move down
            </button>
          )}
          <button type="button" className={cn(item, "text-danger-text [&_svg]:text-danger-text")} disabled={pending} onClick={() => setView("delete")}>
            <Trash2 aria-hidden /> Delete routine
          </button>
        </div>
      )}
      {view === "move" && (
        <div className="-mx-4 grid divide-y divide-border/70" role="group" aria-label="Choose a folder">
          {[{ id: null as string | null, name: "No folder" }, ...folders].map((f) => (
            <button
              key={f.id ?? "none"}
              type="button"
              className={cn(item, f.id === routine.folderId && "bg-brand-soft hover:bg-brand-soft")}
              aria-pressed={f.id === routine.folderId}
              disabled={pending}
              onClick={() => run(() => moveRoutineToFolder({ id: routine.id, folderId: f.id }))}
            >
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              {f.id === routine.folderId && <Check className="text-brand-text!" aria-hidden />}
            </button>
          ))}
          {folders.length === 0 && <p className="px-4 py-3 text-sm text-muted-foreground">Create a folder from the Routines list first.</p>}
        </div>
      )}
      {view === "delete" && (
        <div role="alertdialog" aria-labelledby="delete-routine-q" className="grid gap-3 rounded-xl bg-danger-soft p-4">
          <p id="delete-routine-q" className="text-sm font-medium">
            Delete &ldquo;{routine.name}&rdquo;? Workouts you already logged from it are kept. This can&apos;t be undone.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Button variant="outline" disabled={pending} onClick={() => setView("menu")}>
              Keep it
            </Button>
            <Button
              variant="destructive-solid"
              disabled={pending}
              onClick={() => run(() => deleteRoutine({ id: routine.id }), afterDelete ? () => router.push(afterDelete) : undefined)}
            >
              {pending ? "Deleting…" : "Yes, delete"}
            </Button>
          </div>
        </div>
      )}
      {error && (
        <StatusMessage tone="error" role="alert">
          {error}
        </StatusMessage>
      )}
    </Sheet>
  );
}
