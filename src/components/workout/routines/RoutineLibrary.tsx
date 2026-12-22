"use client";

import { ArrowDown, ArrowUp, ChevronDown, ClipboardCopy, ClipboardList, Compass, Folder, FolderPlus, MoreHorizontal, Pencil, Play, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { startWorkout } from "@/app/(app)/workout/actions";
import { copyPlanSession, createFolder, deleteFolder, moveFolder, renameFolder, startRoutine } from "@/app/(app)/workout/routines/actions";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { ListGroup, ListRow } from "@/components/ui/list";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { StatusMessage } from "@/components/ui/status";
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
const ROUTINE_CARD = "grid gap-3 rounded-2xl border border-border/70 bg-card p-4 shadow-card";
const GROUP_TOGGLE =
  "flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-lg text-left text-sm font-semibold text-muted-foreground transition-colors duration-(--dur-fast) hover:text-foreground";
/** 36 px tall with the touch area stretched to 44 px. */
const SMALL_ACTION = "relative px-2 after:absolute after:inset-x-0 after:-inset-y-1";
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
      <SectionHeader
        id="routines-heading"
        title="Routines"
        className="min-h-11 flex-wrap"
        action={
          <div className="-mr-2 flex shrink-0 items-center">
            <Link href="/workout/routines/new" className={buttonVariants({ variant: "ghost", size: "sm", className: SMALL_ACTION })}>
              <ClipboardList className="text-brand-text" aria-hidden /> New routine
            </Link>
            <Button type="button" variant="ghost" size="sm" className={SMALL_ACTION} onClick={() => setCreatingFolder(true)}>
              <FolderPlus className="text-brand-text" aria-hidden /> New folder
            </Button>
          </div>
        }
      />

      {/* Explore: ready-made programs (Phase 15) */}
      <ListGroup>
        <ListRow href="/workout/routines/explore" icon={<Compass />} iconTone="brand" title="Explore programs" subtitle="Ready-made routines to save and start" />
      </ListGroup>

      {openWorkout && (
        <p className="text-sm text-muted-foreground">
          Finish or discard{" "}
          <Link href={`/workout/log/${openWorkout.id}`} className="font-medium text-brand-text underline underline-offset-4">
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
              <button type="button" onClick={() => toggle(g.key)} aria-expanded={open} className={GROUP_TOGGLE}>
                <ChevronDown className={cn("size-4 shrink-0 transition-transform duration-(--dur-base)", !open && "-rotate-90")} aria-hidden />
                {g.folder && <Folder className="size-4 shrink-0" aria-hidden />}
                <span className="min-w-0 truncate">
                  {g.title} <span className="font-normal tabular-nums">({g.items.length})</span>
                </span>
              </button>
              {g.folder && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setFolderMenu(g.folder!.id)}
                  className="-mr-2 shrink-0 text-muted-foreground"
                  aria-label={`${g.folder.name} folder options`}
                >
                  <MoreHorizontal className="size-5" aria-hidden />
                </Button>
              )}
            </div>
            {open &&
              (g.items.length ? (
                <ul className="grid gap-3">
                  {g.items.map((r) => (
                    <li key={r.id} className={ROUTINE_CARD}>
                      <div className="flex items-start justify-between gap-2">
                        <Link href={`/workout/routines/${r.id}`} className="group/routine min-w-0 flex-1 rounded-md">
                          <p className="text-base font-semibold group-hover/routine:underline">{r.name}</p>
                          <p className="mt-0.5 line-clamp-2 text-[13px] leading-[18px] text-muted-foreground">{r.exerciseNames.join(", ")}</p>
                          <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground tabular-nums">{counts(r.exerciseCount, r.setCount)}</p>
                        </Link>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => setMenuFor(r.id)}
                          className="-mt-2 -mr-2 shrink-0 text-muted-foreground"
                          aria-label={`${r.name} options`}
                        >
                          <MoreHorizontal className="size-5" aria-hidden />
                        </Button>
                      </div>
                      {!openWorkout && (
                        <form action={startRoutine}>
                          <input type="hidden" name="routineId" value={r.id} />
                          <Button type="submit" variant="tonal" className="w-full" aria-label={`Start ${r.name}`}>
                            <Play aria-hidden /> Start routine
                          </Button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState icon={ClipboardList} className="py-5 [&>p]:max-w-[40ch]">
                  {g.folder
                    ? "No routines in this folder yet. Use a routine's options to move it here."
                    : "Save the workouts you repeat as routines to start them in one tap."}
                </EmptyState>
              ))}
          </div>
        );
      })}

      {planSessions.length > 0 && (
        <div className="grid gap-2">
          <button type="button" onClick={() => toggle("plan")} aria-expanded={!collapsed.has("plan")} className={GROUP_TOGGLE}>
            <ChevronDown className={cn("size-4 shrink-0 transition-transform duration-(--dur-base)", collapsed.has("plan") && "-rotate-90")} aria-hidden />
            <span className="min-w-0 truncate">
              My plan <span className="font-normal tabular-nums">({planSessions.length})</span>
            </span>
          </button>
          {!collapsed.has("plan") && (
            <ul className="grid gap-3">
              {planSessions.map((s) => (
                <li key={s.id} className={ROUTINE_CARD}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold">{s.name}</p>
                      <p className="mt-0.5 line-clamp-2 text-[13px] leading-[18px] text-muted-foreground">{s.exerciseNames.join(", ")}</p>
                      <p className="mt-1 text-[13px] leading-[18px] text-muted-foreground tabular-nums">{counts(s.exerciseCount, s.setCount)} · targets from your plan</p>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={pending}
                      onClick={() => copy(s.id)}
                      className="-mt-2 -mr-2 shrink-0 text-muted-foreground"
                      aria-label={`Copy ${s.name} to my routines`}
                      title="Copy to my routines"
                    >
                      <ClipboardCopy className="size-5" aria-hidden />
                    </Button>
                  </div>
                  {!openWorkout && (
                    <form action={startWorkout}>
                      <input type="hidden" name="sessionId" value={s.id} />
                      <Button type="submit" variant="tonal" className="w-full" aria-label={`Start ${s.name}`}>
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
        <StatusMessage tone="error" role="alert">
          {error}
        </StatusMessage>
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
        className="grid gap-4"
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
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} required className="font-normal" />
        </label>
        {error && (
          <StatusMessage tone="error" role="alert">
            {error}
          </StatusMessage>
        )}
        <Button type="submit" size="lg" disabled={pending}>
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
  const item =
    "flex min-h-14 w-full items-center gap-3 px-4 text-left text-[15px] leading-5 font-medium transition-colors duration-(--dur-fast) hover:bg-surface-2 active:bg-surface-3 focus-visible:outline-offset-[-2px] disabled:opacity-45 [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground";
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
        <div className="-mx-4 grid divide-y divide-border/70">
          <button type="button" className={item} onClick={() => setView("rename")}>
            <Pencil aria-hidden /> Rename folder
          </button>
          {!isFirst && (
            <button type="button" className={item} disabled={pending} onClick={() => run(() => moveFolder({ id: folder.id, direction: "up" }))}>
              <ArrowUp aria-hidden /> Move up
            </button>
          )}
          {!isLast && (
            <button type="button" className={item} disabled={pending} onClick={() => run(() => moveFolder({ id: folder.id, direction: "down" }))}>
              <ArrowDown aria-hidden /> Move down
            </button>
          )}
          <button type="button" className={cn(item, "text-danger-text [&_svg]:text-danger-text")} onClick={() => setView("delete")}>
            <Trash2 aria-hidden /> Delete folder
          </button>
        </div>
      ) : (
        <div role="alertdialog" aria-labelledby="delete-folder-q" className="grid gap-3 rounded-xl bg-danger-soft p-4">
          <p id="delete-folder-q" className="text-sm font-medium">
            Delete the folder &ldquo;{folder.name}&rdquo;?
            {routineCount > 0 &&
              ` Its ${routineCount} ${routineCount === 1 ? "routine" : "routines"} can stay (moved out of the folder) or be deleted with it.`}
          </p>
          <div className="grid gap-2">
            <Button variant="destructive-solid" disabled={pending} onClick={() => run(() => deleteFolder({ id: folder.id, deleteRoutines: false }))}>
              {routineCount > 0 ? "Delete folder, keep routines" : "Yes, delete"}
            </Button>
            {routineCount > 0 && (
              <Button
                variant="outline"
                className="text-danger-text"
                disabled={pending}
                onClick={() => run(() => deleteFolder({ id: folder.id, deleteRoutines: true }))}
              >
                Delete folder and its routines
              </Button>
            )}
            <Button variant="outline" disabled={pending} onClick={() => setView("menu")}>
              Cancel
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
