"use client";

import { ArrowDown, ArrowUp, ChevronDown, ClipboardCopy, ClipboardList, Folder, FolderPlus, MoreHorizontal, Pencil, Play, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { startWorkout } from "@/app/(app)/workout/actions";
import { copyPlanSession, createFolder, deleteFolder, moveFolder, renameFolder, startRoutine } from "@/app/(app)/workout/routines/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Sheet } from "../Sheet";
import { RoutineMenu } from "./RoutineMenu";

export interface LibraryRoutine {
  id: string;
  name: string;
  folderId: string | null;
  exerciseNames: string[];
  exerciseCount: number;
  setCount: number;
}
export interface LibraryFolder {
  id: string;
  name: string;
}
export interface PlanSessionItem {
  id: string;
  name: string;
  exerciseNames: string[];
  exerciseCount: number;
  setCount: number;
}

const STORAGE_KEY = "routines.collapsed";
const counts = (exercises: number, sets: number) => `${exercises} ${exercises === 1 ? "exercise" : "exercises"} · ${sets} ${sets === 1 ? "set" : "sets"}`;

/**
 * Workout → Routines: the user's own routines (in collapsible folders) and the generated plan's
 * sessions ("My plan"), each startable in one tap.
 */
export function RoutineLibrary({
  folders,
  routines,
  planSessions,
  openWorkout,
}: {
  folders: readonly LibraryFolder[];
  routines: readonly LibraryRoutine[];
  planSessions: readonly PlanSessionItem[];
  openWorkout: { id: string; name: string } | null;
}) {
  const router = useRouter();
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [folderMenu, setFolderMenu] = useState<string | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Which groups are folded is a per-device convenience.
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
        if (Array.isArray(saved)) setCollapsed(new Set(saved.filter((x) => typeof x === "string")));
      } catch {
        // storage unavailable: everything starts open
      }
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const toggle = (key: string) =>
    setCollapsed((c) => {
      const next = new Set(c);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...next]));
      } catch {
        // ignore
      }
      return next;
    });

  const groups: {
    key: string;
    folder: LibraryFolder | null;
    title: string;
    items: LibraryRoutine[];
  }[] = [
    ...folders.map((f) => ({
      key: f.id,
      folder: f,
      title: f.name,
      items: routines.filter((r) => r.folderId === f.id),
    })),
    {
      key: "none",
      folder: null,
      title: folders.length ? "Other routines" : "My routines",
      items: routines.filter((r) => r.folderId === null || !folders.some((f) => f.id === r.folderId)),
    },
  ];
  const menuRoutine = routines.find((r) => r.id === menuFor);
  const menuGroup = menuRoutine ? groups.find((g) => g.items.includes(menuRoutine)) : undefined;
  const menuFolder = folders.find((f) => f.id === folderMenu);

  const copy = (sessionId: string) =>
    start(async () => {
      setError(null);
      const r = await copyPlanSession({ sessionId });
      if (!r.ok) return setError(r.error);
      router.push(`/workout/routines/${r.id}/edit`);
    });

  return (
    <section className="grid gap-3" aria-labelledby="routines-heading">
      <div className="flex items-center justify-between gap-2">
        <h2 id="routines-heading" className="text-lg font-semibold">
          Routines
        </h2>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Link
          href="/workout/routines/new"
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-muted text-sm font-semibold transition-colors hover:bg-muted/70"
        >
          <ClipboardList className="size-5 text-brand-text" aria-hidden /> New routine
        </Link>
        <button
          type="button"
          onClick={() => setCreatingFolder(true)}
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-muted text-sm font-semibold transition-colors hover:bg-muted/70"
        >
          <FolderPlus className="size-5 text-brand-text" aria-hidden /> New folder
        </button>
      </div>

      {openWorkout && (
        <p className="text-sm text-muted-foreground">
          Finish or discard{" "}
          <Link href={`/workout/log/${openWorkout.id}`} className="font-medium text-primary underline">
            {openWorkout.name}
          </Link>{" "}
          to start another workout.
        </p>
      )}

      {groups.map((g) => {
        if (g.folder === null && g.items.length === 0 && routines.length > 0) return null;
        const open = !collapsed.has(g.key);
        return (
          <div key={g.key} className="grid gap-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => toggle(g.key)}
                aria-expanded={open}
                className="flex flex-1 items-center gap-2 rounded-lg py-1.5 text-left text-sm font-semibold text-muted-foreground hover:text-foreground"
              >
                <ChevronDown className={cn("size-4 transition-transform", !open && "-rotate-90")} aria-hidden />
                {g.folder && <Folder className="size-4" aria-hidden />}
                {g.title} <span className="font-normal">({g.items.length})</span>
              </button>
              {g.folder && (
                <button
                  type="button"
                  onClick={() => setFolderMenu(g.folder!.id)}
                  className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                  aria-label={`${g.folder.name} folder options`}
                >
                  <MoreHorizontal className="size-5" aria-hidden />
                </button>
              )}
            </div>
            {open &&
              (g.items.length ? (
                <ul className="grid gap-2">
                  {g.items.map((r) => (
                    <li key={r.id} className="grid gap-3 rounded-2xl border bg-card p-4">
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/workout/routines/${r.id}`} className="min-w-0 flex-1">
                          <p className="text-base font-semibold hover:underline">{r.name}</p>
                          <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{r.exerciseNames.join(", ")}</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">{counts(r.exerciseCount, r.setCount)}</p>
                        </Link>
                        <button
                          type="button"
                          onClick={() => setMenuFor(r.id)}
                          className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted"
                          aria-label={`${r.name} options`}
                        >
                          <MoreHorizontal className="size-5" aria-hidden />
                        </button>
                      </div>
                      {!openWorkout && (
                        <form action={startRoutine}>
                          <input type="hidden" name="routineId" value={r.id} />
                          <Button
                            type="submit"
                            className="h-11 w-full bg-brand font-semibold text-brand-foreground hover:bg-brand/90"
                            aria-label={`Start ${r.name}`}
                          >
                            <Play aria-hidden /> Start routine
                          </Button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="rounded-xl border border-dashed px-4 py-3 text-sm text-muted-foreground">
                  {g.folder
                    ? "No routines in this folder yet. Use a routine's options to move it here."
                    : "Save the workouts you repeat as routines to start them in one tap."}
                </p>
              ))}
          </div>
        );
      })}

      {planSessions.length > 0 && (
        <div className="grid gap-2">
          <button
            type="button"
            onClick={() => toggle("plan")}
            aria-expanded={!collapsed.has("plan")}
            className="flex items-center gap-2 rounded-lg py-1.5 text-left text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <ChevronDown className={cn("size-4 transition-transform", collapsed.has("plan") && "-rotate-90")} aria-hidden />
            My plan <span className="font-normal">({planSessions.length})</span>
          </button>
          {!collapsed.has("plan") && (
            <ul className="grid gap-2">
              {planSessions.map((s) => (
                <li key={s.id} className="grid gap-3 rounded-2xl border bg-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold">{s.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{s.exerciseNames.join(", ")}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{counts(s.exerciseCount, s.setCount)} · targets from your plan</p>
                    </div>
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => copy(s.id)}
                      className="grid size-9 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted disabled:opacity-50"
                      aria-label={`Copy ${s.name} to my routines`}
                      title="Copy to my routines"
                    >
                      <ClipboardCopy className="size-5" aria-hidden />
                    </button>
                  </div>
                  {!openWorkout && (
                    <form action={startWorkout}>
                      <input type="hidden" name="sessionId" value={s.id} />
                      <Button
                        type="submit"
                        className="h-11 w-full bg-brand font-semibold text-brand-foreground hover:bg-brand/90"
                        aria-label={`Start ${s.name}`}
                      >
                        <Play aria-hidden /> Start routine
                      </Button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {menuRoutine && menuGroup && (
        <RoutineMenu
          routine={menuRoutine}
          folders={folders}
          isFirst={menuGroup.items[0] === menuRoutine}
          isLast={menuGroup.items.at(-1) === menuRoutine}
          onClose={() => setMenuFor(null)}
        />
      )}
      {creatingFolder && <FolderNameSheet title="New folder" onClose={() => setCreatingFolder(false)} save={(name) => createFolder({ name })} />}
      {menuFolder && (
        <FolderMenu
          folder={menuFolder}
          routineCount={routines.filter((r) => r.folderId === menuFolder.id).length}
          isFirst={folders[0]?.id === menuFolder.id}
          isLast={folders.at(-1)?.id === menuFolder.id}
          onClose={() => setFolderMenu(null)}
        />
      )}
    </section>
  );
}

function FolderNameSheet({
  title,
  initial = "",
  onClose,
  save,
}: {
  title: string;
  initial?: string;
  onClose: () => void;
  save: (name: string) => Promise<{ ok: boolean; error?: string }>;
}) {
  const router = useRouter();
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <Sheet open onClose={onClose} title={title}>
      <form
        className="grid gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            const r = await save(name);
            if (!r.ok) return setError(r.error ?? "Couldn't save that. Please try again.");
            onClose();
            router.refresh();
          });
        }}
      >
        <label className="grid gap-1.5 text-sm font-medium">
          Folder name
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            required
            className="h-11 rounded-lg border border-input bg-background px-3 text-base font-normal"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="h-11" disabled={pending}>
          {pending ? "Saving…" : "Save folder"}
        </Button>
      </form>
    </Sheet>
  );
}

function FolderMenu({
  folder,
  routineCount,
  isFirst,
  isLast,
  onClose,
}: {
  folder: LibraryFolder;
  routineCount: number;
  isFirst: boolean;
  isLast: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [view, setView] = useState<"menu" | "rename" | "delete">("menu");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const item = "flex h-12 w-full items-center gap-3 rounded-xl px-3 text-left font-medium hover:bg-muted disabled:opacity-50";
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>) =>
    start(async () => {
      const r = await fn();
      if (!r.ok) return setError(r.error ?? "Couldn't save that. Please try again.");
      onClose();
      router.refresh();
    });

  if (view === "rename")
    return <FolderNameSheet title="Rename folder" initial={folder.name} onClose={onClose} save={(name) => renameFolder({ id: folder.id, name })} />;
  return (
    <Sheet open onClose={onClose} title={folder.name}>
      {view === "menu" ? (
        <div className="grid gap-1">
          <button type="button" className={item} onClick={() => setView("rename")}>
            <Pencil className="size-5" aria-hidden /> Rename folder
          </button>
          {!isFirst && (
            <button type="button" className={item} disabled={pending} onClick={() => run(() => moveFolder({ id: folder.id, direction: "up" }))}>
              <ArrowUp className="size-5" aria-hidden /> Move up
            </button>
          )}
          {!isLast && (
            <button type="button" className={item} disabled={pending} onClick={() => run(() => moveFolder({ id: folder.id, direction: "down" }))}>
              <ArrowDown className="size-5" aria-hidden /> Move down
            </button>
          )}
          <button type="button" className={cn(item, "text-destructive")} onClick={() => setView("delete")}>
            <Trash2 className="size-5" aria-hidden /> Delete folder
          </button>
        </div>
      ) : (
        <div role="alertdialog" aria-labelledby="delete-folder-q" className="grid gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3">
          <p id="delete-folder-q" className="text-sm font-medium">
            Delete the folder &ldquo;{folder.name}&rdquo;?
            {routineCount > 0 &&
              ` Its ${routineCount} ${routineCount === 1 ? "routine" : "routines"} can stay (moved out of the folder) or be deleted with it.`}
          </p>
          <div className="grid gap-2">
            <Button variant="destructive" className="h-10" disabled={pending} onClick={() => run(() => deleteFolder({ id: folder.id, deleteRoutines: false }))}>
              {routineCount > 0 ? "Delete folder, keep routines" : "Yes, delete"}
            </Button>
            {routineCount > 0 && (
              <Button
                variant="outline"
                className="h-10 border-destructive/50 text-destructive"
                disabled={pending}
                onClick={() => run(() => deleteFolder({ id: folder.id, deleteRoutines: true }))}
              >
                Delete folder and its routines
              </Button>
            )}
            <Button variant="ghost" className="h-10" disabled={pending} onClick={() => setView("menu")}>
              Cancel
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
