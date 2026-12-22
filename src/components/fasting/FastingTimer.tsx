"use client";

import { AlertTriangle, Check, Flame, Hourglass, Pencil, Trophy, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { deleteFast, editFast, endFast, startFast, type FastActionResult } from "@/app/(app)/food/fasting/actions";
import { LocalTime } from "@/components/LocalTime";
import { Sheet } from "@/components/workout/Sheet";
import { DISCLAIMER } from "@/lib/config";
import {
  FASTING_INFO,
  FASTING_PRESETS,
  fastingFlags,
  fastStatus,
  formatClock,
  formatHours,
  goalLabel,
  isCompleted,
  MAX_BACKDATE_HOURS,
  MAX_GOAL_HOURS,
  MIN_GOAL_HOURS,
  phaseFor,
  type FastingFlag,
} from "@/lib/fasting/fasting";
import { cn } from "@/lib/utils";
import { FastingRing } from "./FastingRing";
import { useNow } from "./useNow";

export type FastView = { id: string; startedAt: string; endedAt: string | null; goalHours: number };

const HOUR_MS = 3_600_000;

/** "YYYY-MM-DDTHH:MM" in the browser's zone, for <input type="datetime-local">. */
function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return new Date(ms - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
/** The instant a datetime-local value means in the browser's zone, or null. */
function fromLocalInput(value: string): string | null {
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

/** The fasting page: the running fast (or a way to start one), streak, history and safety notes. */
export function FastingTimer({
  running,
  history,
  streak,
  summary,
  ageYears,
}: {
  running: FastView | null;
  history: FastView[];
  streak: number;
  summary: { completed: number; longestMs: number };
  ageYears: number | null;
}) {
  return (
    <div className="grid gap-4">
      {running ? <RunningFast fast={running} ageYears={ageYears} /> : <StartFast ageYears={ageYears} />}

      <dl className="grid grid-cols-3 gap-2 text-center">
        <Stat icon={<Flame className="size-4" aria-hidden />} label="Day streak" value={String(streak)} />
        <Stat icon={<Check className="size-4" aria-hidden />} label="Goals reached" value={String(summary.completed)} />
        <Stat icon={<Trophy className="size-4" aria-hidden />} label="Longest" value={summary.longestMs > 0 ? formatHours(summary.longestMs) : "–"} />
      </dl>

      <History fasts={history} />

      <section aria-labelledby="fast-info-h" className="grid gap-1 rounded-3xl border bg-card p-4 text-sm">
        <h2 id="fast-info-h" className="font-semibold">
          Before you fast
        </h2>
        <p className="text-muted-foreground">{FASTING_INFO}</p>
        <p className="font-medium">{DISCLAIMER}</p>
      </section>
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="grid gap-0.5 rounded-2xl border bg-card px-2 py-3">
      <dt className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
        <span className="text-brand-text">{icon}</span>
        {label}
      </dt>
      <dd className="text-lg font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function Flags({ flags }: { flags: FastingFlag[] }) {
  if (flags.length === 0) return null;
  return (
    <ul className="grid gap-2" aria-label="Safety notes">
      {flags.map((f) => (
        <li
          key={f.message}
          className={cn(
            "flex items-start gap-2 rounded-2xl px-3 py-2 text-sm",
            f.level === "danger" ? "bg-destructive/10 text-destructive" : "bg-amber-500/10 text-amber-800 dark:text-amber-300",
          )}
        >
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>{f.message}</span>
        </li>
      ))}
    </ul>
  );
}

function ErrorText({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-destructive">
      {error}
    </p>
  );
}

function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<FastActionResult>, onDone?: () => void) =>
    start(async () => {
      setError(null);
      const r = await action();
      if (!r.ok) return setError(r.error);
      onDone?.();
      router.refresh();
    });
  return { pending, error, run };
}

function RunningFast({ fast, ageYears }: { fast: FastView; ageYears: number | null }) {
  const now = useNow();
  const { pending, error, run } = useAction();
  // Edit also rescues a fast left running past the 7 days that can be stored (it can only be ended by a set time).
  const [editing, setEditing] = useState(false);
  const status = now === null ? null : fastStatus(fast, new Date(now));
  const phase = phaseFor(status ? status.elapsedMs / HOUR_MS : 0);
  const endsAt = new Date(Date.parse(fast.startedAt) + fast.goalHours * HOUR_MS).toISOString();
  const done = status?.reachedGoal ?? false;

  return (
    <section aria-labelledby="fast-now-h" className="grid justify-items-center gap-4 rounded-3xl border bg-card p-5">
      <div className="grid w-full gap-0.5">
        <h2 id="fast-now-h" className="font-semibold">
          {done ? "Goal reached. Nice work!" : "You're fasting"}
        </h2>
        <p className="text-sm text-muted-foreground">
          Goal {goalLabel(fast.goalHours)} · started <LocalTime iso={fast.startedAt} />
        </p>
      </div>

      <FastingRing progress={status?.ringProgress ?? 0} done={done}>
        <div className="grid gap-1">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Elapsed</span>
          <span role="timer" aria-label="Time fasted" className="text-4xl font-semibold tabular-nums">
            {status ? formatClock(status.elapsedMs) : "--:--:--"}
          </span>
          <span className="text-sm text-muted-foreground tabular-nums">
            {status === null ? " " : done ? `+${formatHours(status.overMs)} past goal` : `${formatHours(status.remainingMs)} to go`}
          </span>
        </div>
      </FastingRing>

      <div className="grid w-full gap-1 rounded-2xl bg-brand/10 px-4 py-3">
        <p className="flex items-center gap-2 font-medium text-brand-text">
          <Hourglass className="size-4" aria-hidden /> {phase.label}
        </p>
        <p className="text-sm text-muted-foreground">{phase.description}</p>
      </div>

      <p className="w-full text-sm text-muted-foreground">
        {done ? "You reached your goal at " : "You'll reach your goal at "}
        <LocalTime iso={endsAt} />.
      </p>

      <div className="w-full">
        <Flags flags={fastingFlags({ goalHours: fast.goalHours, ageYears })} />
      </div>

      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => endFast({ id: fast.id }))}
        className={cn(
          "h-12 w-full rounded-2xl text-base font-semibold disabled:opacity-60",
          done ? "bg-brand text-brand-foreground" : "border bg-background hover:bg-muted",
        )}
      >
        {pending ? "Ending…" : done ? "End fast" : "End fast early"}
      </button>
      <ErrorText error={error} />
      <button
        type="button"
        onClick={() => setEditing(true)}
        className="flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-medium text-muted-foreground hover:bg-muted"
      >
        <Pencil className="size-4" aria-hidden /> Edit times or delete
      </button>
      <Sheet open={editing} onClose={() => setEditing(false)} title="Edit fast" description="Set when it started and ended, or delete it.">
        {editing && <EditFast fast={fast} onDone={() => setEditing(false)} />}
      </Sheet>
    </section>
  );
}

function StartFast({ ageYears }: { ageYears: number | null }) {
  const { pending, error, run } = useAction();
  const [preset, setPreset] = useState<number | "custom">(16);
  const [custom, setCustom] = useState("16");
  const [earlier, setEarlier] = useState(false);
  const [startedLocal, setStartedLocal] = useState("");
  const ids = { custom: useId(), earlier: useId(), time: useId() };

  const goalHours = preset === "custom" ? Number(custom) : preset;
  const goalValid = Number.isFinite(goalHours) && goalHours >= MIN_GOAL_HOURS && goalHours <= MAX_GOAL_HOURS;
  const startedAt = earlier ? fromLocalInput(startedLocal) : null;

  const toggleEarlier = (on: boolean) => {
    setEarlier(on);
    if (on && !startedLocal) setStartedLocal(toLocalInput(Date.now() - 2 * HOUR_MS));
  };

  return (
    <section aria-labelledby="fast-start-h" className="grid gap-4 rounded-3xl border bg-card p-5">
      <div className="grid gap-0.5">
        <h2 id="fast-start-h" className="font-semibold">
          Start a fast
        </h2>
        <p className="text-sm text-muted-foreground">Pick how many hours to fast. The rest of the day is your eating window.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Fasting plan">
        {FASTING_PRESETS.map((p) => (
          <button
            key={p.label}
            type="button"
            aria-pressed={preset === p.hours}
            onClick={() => setPreset(p.hours)}
            className={cn(
              "grid gap-0.5 rounded-2xl border px-3 py-3 text-left transition-colors",
              preset === p.hours ? "border-brand bg-brand text-brand-foreground" : "hover:bg-muted",
            )}
          >
            <span className="text-lg font-semibold tabular-nums">{p.label}</span>
            <span className={cn("text-xs", preset === p.hours ? "opacity-90" : "text-muted-foreground")}>{p.hint}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={preset === "custom"}
          onClick={() => setPreset("custom")}
          className={cn("h-10 rounded-xl border px-3 text-sm font-medium", preset === "custom" ? "border-brand bg-brand text-brand-foreground" : "hover:bg-muted")}
        >
          Custom
        </button>
        {preset === "custom" && (
          <label htmlFor={ids.custom} className="flex items-center gap-2 text-sm">
            <input
              id={ids.custom}
              type="number"
              inputMode="decimal"
              min={MIN_GOAL_HOURS}
              max={MAX_GOAL_HOURS}
              step={0.5}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              aria-invalid={!goalValid}
              className="h-10 w-24 rounded-xl border bg-background px-3 tabular-nums"
            />
            hours
          </label>
        )}
      </div>
      {!goalValid && <p className="text-sm text-destructive">Choose between {MIN_GOAL_HOURS} and {MAX_GOAL_HOURS} hours.</p>}

      <div className="grid gap-2">
        <label htmlFor={ids.earlier} className="flex items-center gap-2 text-sm font-medium">
          <input id={ids.earlier} type="checkbox" checked={earlier} onChange={(e) => toggleEarlier(e.target.checked)} className="size-4 accent-brand" />I started earlier
        </label>
        {earlier && (
          <div className="grid gap-1">
            <label htmlFor={ids.time} className="text-sm text-muted-foreground">
              When did your last meal end? (up to {MAX_BACKDATE_HOURS} hours ago)
            </label>
            <input
              id={ids.time}
              type="datetime-local"
              value={startedLocal}
              onChange={(e) => setStartedLocal(e.target.value)}
              className="h-11 rounded-xl border bg-background px-3"
            />
          </div>
        )}
      </div>

      {goalValid && <Flags flags={fastingFlags({ goalHours, ageYears })} />}

      <button
        type="button"
        disabled={pending || !goalValid || (earlier && !startedAt)}
        onClick={() => run(() => startFast(startedAt ? { goalHours, startedAt } : { goalHours }))}
        className="h-12 rounded-2xl bg-brand text-base font-semibold text-brand-foreground shadow-sm disabled:opacity-60"
      >
        {pending ? "Starting…" : `Start ${goalValid ? goalLabel(goalHours) : ""} fast`}
      </button>
      <ErrorText error={error} />
    </section>
  );
}

function History({ fasts }: { fasts: FastView[] }) {
  const [editing, setEditing] = useState<FastView | null>(null);
  return (
    <section aria-labelledby="fast-history-h" className="overflow-hidden rounded-3xl border bg-card">
      <h2 id="fast-history-h" className="px-4 pt-4 pb-2 font-semibold">
        Past fasts
      </h2>
      {fasts.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-muted-foreground">Your finished fasts will show up here.</p>
      ) : (
        <ul className="divide-y border-t">
          {fasts.map((f) => {
            const s = fastStatus(f, new Date(0));
            const completed = isCompleted(f);
            return (
              <li key={f.id} className="flex items-center gap-3 px-4 py-3">
                <span
                  className={cn("grid size-9 shrink-0 place-items-center rounded-full", completed ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" : "bg-muted text-muted-foreground")}
                  aria-hidden
                >
                  {completed ? <Check className="size-4" /> : <Hourglass className="size-4" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium tabular-nums">
                    {formatHours(s.elapsedMs)} <span className="font-normal text-muted-foreground">of {goalLabel(f.goalHours)}</span>
                  </p>
                  <p className="text-sm text-muted-foreground">
                    <LocalTime iso={f.startedAt} /> · {completed ? "Goal reached" : "Ended early"}
                  </p>
                </div>
                <button type="button" onClick={() => setEditing(f)} className="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted" aria-label="Edit this fast">
                  <Pencil className="size-4" aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Sheet open={editing !== null} onClose={() => setEditing(null)} title="Edit fast">
        {editing && <EditFast key={editing.id} fast={editing} onDone={() => setEditing(null)} />}
      </Sheet>
    </section>
  );
}

function EditFast({ fast, onDone }: { fast: FastView; onDone: () => void }) {
  const { pending, error, run } = useAction();
  const [started, setStarted] = useState(() => toLocalInput(Date.parse(fast.startedAt)));
  const [ended, setEnded] = useState(() => (fast.endedAt ? toLocalInput(Date.parse(fast.endedAt)) : ""));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ids = { start: useId(), end: useId() };
  const startedAt = fromLocalInput(started);
  const endedAt = fromLocalInput(ended);

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <label htmlFor={ids.start} className="text-sm font-medium">
          Started
        </label>
        <input id={ids.start} type="datetime-local" value={started} onChange={(e) => setStarted(e.target.value)} className="h-11 rounded-xl border bg-background px-3" />
      </div>
      <div className="grid gap-1">
        <label htmlFor={ids.end} className="text-sm font-medium">
          Ended
        </label>
        <input id={ids.end} type="datetime-local" value={ended} onChange={(e) => setEnded(e.target.value)} className="h-11 rounded-xl border bg-background px-3" />
      </div>
      <ErrorText error={error} />
      <button
        type="button"
        disabled={pending || !startedAt || !endedAt}
        onClick={() => startedAt && endedAt && run(() => editFast({ id: fast.id, startedAt, endedAt }), onDone)}
        className="h-12 rounded-2xl bg-brand font-semibold text-brand-foreground disabled:opacity-60"
      >
        Save
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => (confirmDelete ? run(() => deleteFast({ id: fast.id }), onDone) : setConfirmDelete(true))}
        className="flex h-11 items-center justify-center gap-2 rounded-2xl text-sm font-medium text-destructive hover:bg-destructive/10"
      >
        <Trash2 className="size-4" aria-hidden /> {confirmDelete ? "Tap again to delete this fast" : "Delete fast"}
      </button>
    </div>
  );
}
