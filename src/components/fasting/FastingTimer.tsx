"use client";

import { AlertTriangle, Check, Flame, Hourglass, Pencil, Trophy, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { deleteFast, editFast, endFast, startFast, type FastActionResult } from "@/app/(app)/food/fasting/actions";
import { LocalTime } from "@/components/LocalTime";
import { caption, cardSurface, choiceTile, errorText, heroSurface } from "@/components/food/surfaces";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { IconTile } from "@/components/ui/icon-tile";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListGroup } from "@/components/ui/list";
import { StatGrid } from "@/components/ui/stat";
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
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
      {running ? <RunningFast fast={running} ageYears={ageYears} /> : <StartFast ageYears={ageYears} />}

      <StatGrid cols={3}>
        <Stat icon={<Flame aria-hidden />} label="Day streak" value={String(streak)} />
        <Stat icon={<Check aria-hidden />} label="Goals reached" value={String(summary.completed)} />
        <Stat icon={<Trophy aria-hidden />} label="Longest" value={summary.longestMs > 0 ? formatHours(summary.longestMs) : "–"} />
      </StatGrid>

      <History fasts={history} />

      <section aria-labelledby="fast-info-h" className={cn(cardSurface, "grid gap-1 p-4 text-sm")}>
        <h2 id="fast-info-h" className="text-base font-semibold">
          Before you fast
        </h2>
        <p className="text-muted-foreground">{FASTING_INFO}</p>
        <p className="font-medium">{DISCLAIMER}</p>
      </section>
    </div>
  );
}

/** A stat tile on the page background (the look of `StatTile surface="card"`, with the value as the `<dd>`'s own text). */
function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="grid min-w-0 content-start gap-1 rounded-xl border border-border/70 bg-card p-3 shadow-card">
      <dt className="flex items-start gap-1.5 text-[13px] leading-[18px] text-muted-foreground [&_svg]:mt-0.5 [&_svg]:size-3.5 [&_svg]:shrink-0">
        {icon}
        <span className="min-w-0">{label}</span>
      </dt>
      <dd className="type-stat min-w-0">{value}</dd>
    </div>
  );
}

function Flags({ flags }: { flags: FastingFlag[] }) {
  if (flags.length === 0) return null;
  return (
    <ul className="grid gap-2" aria-label="Safety notes">
      {flags.map((f) => (
        <li key={f.message} className={cn("flex items-start gap-2.5 rounded-xl p-3.5 text-sm", f.level === "danger" ? "bg-danger-soft" : "bg-warning-soft")}>
          <AlertTriangle className={cn("mt-px size-[18px] shrink-0", f.level === "danger" ? "text-danger-text" : "text-warning-text")} aria-hidden />
          <span className="min-w-0 font-medium">{f.message}</span>
        </li>
      ))}
    </ul>
  );
}

function ErrorText({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className={errorText}>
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
    <section aria-labelledby="fast-now-h" className={cn(heroSurface, "grid grid-cols-[minmax(0,1fr)] justify-items-center gap-5")}>
      <div className="grid w-full gap-0.5">
        <h2 id="fast-now-h" className="text-lg font-semibold">
          {done ? "Goal reached. Nice work!" : "You're fasting"}
        </h2>
        <p className={caption}>
          Goal {goalLabel(fast.goalHours)} · started <LocalTime iso={fast.startedAt} />
        </p>
      </div>

      <FastingRing progress={status?.ringProgress ?? 0} done={done}>
        <div className="grid gap-1.5">
          <span className="type-overline text-muted-foreground">Elapsed</span>
          <span role="timer" aria-label="Time fasted" className="font-sans text-[clamp(2.25rem,11vw,3rem)] leading-none font-bold tabular-nums">
            {status ? formatClock(status.elapsedMs) : "--:--:--"}
          </span>
          <span className={cn(caption, "tabular-nums")}>
            {status === null ? " " : done ? `+${formatHours(status.overMs)} past goal` : `${formatHours(status.remainingMs)} to go`}
          </span>
        </div>
      </FastingRing>

      <Card variant="tint" tone="brand" className="w-full gap-1">
        <p className="flex items-center gap-2 text-[15px] leading-5 font-semibold text-brand-text">
          <Hourglass className="size-4 shrink-0" aria-hidden /> {phase.label}
        </p>
        <p className="text-sm text-muted-foreground">{phase.description}</p>
      </Card>

      <p className={cn(caption, "w-full")}>
        {done ? "You reached your goal at " : "You'll reach your goal at "}
        <LocalTime iso={endsAt} />.
      </p>

      <div className="w-full empty:hidden">
        <Flags flags={fastingFlags({ goalHours: fast.goalHours, ageYears })} />
      </div>

      <div className="grid w-full justify-items-center gap-2">
        <Button type="button" variant={done ? "default" : "outline"} size="lg" className="w-full" disabled={pending} onClick={() => run(() => endFast({ id: fast.id }))}>
          {pending ? "Ending…" : done ? "End fast" : "End fast early"}
        </Button>
        <ErrorText error={error} />
        <Button type="button" variant="ghost" className="text-sm font-medium text-muted-foreground" onClick={() => setEditing(true)}>
          <Pencil className="size-4" aria-hidden /> Edit times or delete
        </Button>
      </div>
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
    <section aria-labelledby="fast-start-h" className={cn(heroSurface, "grid grid-cols-[minmax(0,1fr)] gap-5")}>
      <div className="grid gap-0.5">
        <h2 id="fast-start-h" className="text-lg font-semibold">
          Start a fast
        </h2>
        <p className={caption}>Pick how many hours to fast. The rest of the day is your eating window.</p>
      </div>

      <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2 sm:grid-cols-[repeat(4,minmax(0,1fr))]" role="group" aria-label="Fasting plan">
        {FASTING_PRESETS.map((p) => (
          <button key={p.label} type="button" aria-pressed={preset === p.hours} onClick={() => setPreset(p.hours)} className={cn("flex min-h-16 items-start gap-1 rounded-xl p-3 text-left", choiceTile(preset === p.hours))}>
            <span className="grid min-w-0 flex-1 gap-0.5">
              <span className="text-lg leading-6 font-semibold tabular-nums">{p.label}</span>
              <span className={caption}>{p.hint}</span>
            </span>
            {preset === p.hours && <Check className="mt-0.5 size-4 shrink-0 text-brand-text" aria-hidden />}
          </button>
        ))}
      </div>

      <div className="flex min-h-11 flex-wrap items-center gap-2">
        <Chip selected={preset === "custom"} onClick={() => setPreset("custom")}>
          Custom
        </Chip>
        {preset === "custom" && (
          <label htmlFor={ids.custom} className="flex items-center gap-2 text-sm">
            <Input
              id={ids.custom}
              type="number"
              inputMode="decimal"
              min={MIN_GOAL_HOURS}
              max={MAX_GOAL_HOURS}
              step={0.5}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              aria-invalid={!goalValid}
              className="h-11 w-24 tabular-nums"
            />
            hours
          </label>
        )}
      </div>
      {!goalValid && (
        <p className={errorText}>
          Choose between {MIN_GOAL_HOURS} and {MAX_GOAL_HOURS} hours.
        </p>
      )}

      <div className="grid gap-2">
        <label htmlFor={ids.earlier} className="flex min-h-11 w-fit items-center gap-2.5 text-sm font-medium">
          <input id={ids.earlier} type="checkbox" checked={earlier} onChange={(e) => toggleEarlier(e.target.checked)} className="size-5 rounded-[6px] accent-(--brand)" />I started earlier
        </label>
        {earlier && (
          <div className="grid gap-1.5">
            <label htmlFor={ids.time} className={caption}>
              When did your last meal end? (up to {MAX_BACKDATE_HOURS} hours ago)
            </label>
            <Input id={ids.time} type="datetime-local" value={startedLocal} onChange={(e) => setStartedLocal(e.target.value)} />
          </div>
        )}
      </div>

      {goalValid && <Flags flags={fastingFlags({ goalHours, ageYears })} />}

      <div className="grid gap-2">
        <Button type="button" size="lg" disabled={pending || !goalValid || (earlier && !startedAt)} onClick={() => run(() => startFast(startedAt ? { goalHours, startedAt } : { goalHours }))}>
          {pending ? "Starting…" : `Start ${goalValid ? goalLabel(goalHours) : ""} fast`}
        </Button>
        <ErrorText error={error} />
      </div>
    </section>
  );
}

function History({ fasts }: { fasts: FastView[] }) {
  const [editing, setEditing] = useState<FastView | null>(null);
  return (
    <section aria-labelledby="fast-history-h" className="grid gap-3">
      <SectionHeader id="fast-history-h" title="Past fasts" />
      {fasts.length === 0 ? (
        <EmptyState icon={Hourglass}>Your finished fasts will show up here.</EmptyState>
      ) : (
        <ListGroup>
          {fasts.map((f) => {
            const s = fastStatus(f, new Date(0));
            const completed = isCompleted(f);
            return (
              <li key={f.id} className="flex min-h-14 items-center gap-3 py-2 pr-2 pl-4">
                <IconTile tone={completed ? "success" : "neutral"}>{completed ? <Check /> : <Hourglass />}</IconTile>
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] leading-5 font-medium tabular-nums">
                    {formatHours(s.elapsedMs)} <span className="font-normal text-muted-foreground">of {goalLabel(f.goalHours)}</span>
                  </p>
                  <p className={caption}>
                    <LocalTime iso={f.startedAt} /> · {completed ? "Goal reached" : "Ended early"}
                  </p>
                </div>
                <Button type="button" variant="ghost" size="icon" onClick={() => setEditing(f)} className="text-muted-foreground" aria-label="Edit this fast">
                  <Pencil className="size-4" aria-hidden />
                </Button>
              </li>
            );
          })}
        </ListGroup>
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
      <div className="grid gap-1.5">
        <Label htmlFor={ids.start}>Started</Label>
        <Input id={ids.start} type="datetime-local" value={started} onChange={(e) => setStarted(e.target.value)} />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={ids.end}>Ended</Label>
        <Input id={ids.end} type="datetime-local" value={ended} onChange={(e) => setEnded(e.target.value)} />
      </div>
      <ErrorText error={error} />
      <Button type="button" size="lg" disabled={pending || !startedAt || !endedAt} onClick={() => startedAt && endedAt && run(() => editFast({ id: fast.id, startedAt, endedAt }), onDone)}>
        Save
      </Button>
      <Button type="button" variant={confirmDelete ? "destructive-solid" : "destructive"} disabled={pending} onClick={() => (confirmDelete ? run(() => deleteFast({ id: fast.id }), onDone) : setConfirmDelete(true))}>
        <Trash2 className="size-4" aria-hidden /> {confirmDelete ? "Tap again to delete this fast" : "Delete fast"}
      </Button>
    </div>
  );
}
