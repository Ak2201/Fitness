"use client";

import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Play, RefreshCw, Shuffle, Zap } from "lucide-react";
import { previewQuickWorkout, startQuickWorkout } from "@/app/(app)/workout/quickActions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Chip, chipRowWrap } from "@/components/ui/chip";
import { Segmented } from "@/components/ui/segmented";
import { Sheet } from "@/components/ui/sheet";
import { StatusMessage } from "@/components/ui/status";
import { DISCLAIMER } from "@/lib/config";
import type { QuickPreview } from "@/lib/training/quick";
import {
  FINISHER_LABELS,
  FINISHER_MINUTES,
  QUICK_FOCUS_LABELS,
  QUICK_FOCUSES,
  QUICK_MINUTES,
  QUICK_MUSCLE_LABELS,
  QUICK_MUSCLES,
  type FinisherType,
  type QuickChoices,
  type QuickFocus,
  type QuickMinutes,
  type QuickMuscle,
  type QuickPlace,
} from "@/lib/training/quickChoices";

const LABEL = "text-sm font-medium";

/**
 * "Quick workout" (Phase 19): a button for the Workout tab's quick start and the sheet it opens. The sheet only holds
 * choices; the server builds the preview from them (and builds it again at Start), so nothing it shows is trusted.
 */
export function QuickWorkoutSheet({ placeLabel, finisherTypes }: { placeLabel: string; finisherTypes: readonly FinisherType[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="secondary" size="lg" className="w-full justify-start gap-3 px-4" onClick={() => setOpen(true)}>
        <Zap className="text-brand-text" aria-hidden /> Quick workout
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Quick workout" description="Built now for the time you have and what's around you.">
        {open && <QuickWorkoutForm placeLabel={placeLabel} finisherTypes={finisherTypes} />}
      </Sheet>
    </>
  );
}

export function QuickWorkoutForm({ placeLabel, finisherTypes }: { placeLabel: string; finisherTypes: readonly FinisherType[] }) {
  const [focus, setFocus] = useState<QuickFocus>("full_body");
  const [muscles, setMuscles] = useState<QuickMuscle[]>([]);
  const [minutes, setMinutes] = useState<QuickMinutes>(45);
  const [place, setPlace] = useState<QuickPlace>("mine");
  const [variant, setVariant] = useState(0);
  const [swaps, setSwaps] = useState<number[]>([]);
  const [finisherType, setFinisherType] = useState<FinisherType | null>(null);
  const [finisherMinutes, setFinisherMinutes] = useState(10);

  const [latest, setPreview] = useState<QuickPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, startLoading] = useTransition();
  const [starting, startStarting] = useTransition();
  const request = useRef(0);
  const ids = { focus: useId(), muscles: useId(), finisher: useId() };

  const choices: QuickChoices = {
    focus,
    muscles: focus === "muscles" ? muscles : [],
    minutes,
    place,
    variant,
    swaps,
    finisher: finisherType ? { type: finisherType, minutes: finisherMinutes } : null,
  };
  const key = JSON.stringify(choices);
  const needsMuscles = focus === "muscles" && muscles.length === 0;

  useEffect(() => {
    if (needsMuscles) {
      request.current++; // drop any answer still on its way
      return;
    }
    const id = ++request.current;
    startLoading(async () => {
      const r = await previewQuickWorkout(JSON.parse(key));
      if (id !== request.current) return; // a newer choice is on its way
      if (r.ok) {
        setPreview(r.preview);
        setError(null);
      } else setError(r.error);
    });
  }, [key, needsMuscles]);

  // Changing what the workout is about starts the swaps over (they point at slots of the old list).
  const change = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setSwaps([]);
  };
  const toggleMuscle = (m: QuickMuscle) => {
    setMuscles((list) => (list.includes(m) ? list.filter((x) => x !== m) : QUICK_MUSCLES.filter((x) => x === m || list.includes(x))));
    setSwaps([]);
  };
  const swap = (slot: number) =>
    setSwaps((s) => {
      const next = Array.from({ length: Math.max(s.length, slot + 1) }, (_, i) => s[i] ?? 0);
      next[slot] += 1;
      return next;
    });
  const start = () =>
    startStarting(async () => {
      const r = await startQuickWorkout(choices);
      if (r && !r.ok) setError(r.error);
    });

  const preview = needsMuscles ? null : latest;
  const empty = preview !== null && preview.exercises.length === 0;
  return (
    <>
      <div className="grid gap-2">
        <p id={ids.focus} className={LABEL}>
          Focus
        </p>
        <div role="group" aria-labelledby={ids.focus} className={chipRowWrap}>
          {QUICK_FOCUSES.map((f) => (
            <Chip key={f} selected={focus === f} onClick={() => change(setFocus)(f)}>
              {QUICK_FOCUS_LABELS[f]}
            </Chip>
          ))}
        </div>
        {focus === "muscles" && (
          <div role="group" aria-label="Muscles" className={chipRowWrap}>
            {QUICK_MUSCLES.map((m) => (
              <Chip key={m} selected={muscles.includes(m)} onClick={() => toggleMuscle(m)}>
                {QUICK_MUSCLE_LABELS[m]}
              </Chip>
            ))}
          </div>
        )}
      </div>

      <div className="grid gap-2">
        <p className={LABEL}>Time (minutes)</p>
        <Segmented label="Time in minutes" options={QUICK_MINUTES.map((m) => ({ value: m, label: String(m) }))} value={minutes} onChange={change(setMinutes)} />
      </div>

      <div className="grid gap-2">
        <p className={LABEL}>Where</p>
        <Segmented
          label="Where"
          options={[
            { value: "mine" as const, label: placeLabel },
            { value: "bodyweight" as const, label: "Bodyweight only" },
          ]}
          value={place}
          onChange={change(setPlace)}
        />
      </div>

      <div className="grid gap-2">
        <p id={ids.finisher} className={LABEL}>
          Cardio finisher
        </p>
        <div role="group" aria-labelledby={ids.finisher} className={chipRowWrap}>
          <Chip selected={finisherType === null} onClick={() => setFinisherType(null)}>
            None
          </Chip>
          {finisherTypes.map((t) => (
            <Chip key={t} selected={finisherType === t} onClick={() => setFinisherType(t)}>
              {FINISHER_LABELS[t]}
            </Chip>
          ))}
        </div>
        {finisherType && (
          <Segmented
            label="Finisher minutes"
            options={FINISHER_MINUTES.map((m) => ({ value: m, label: `${m} min` }))}
            value={finisherMinutes}
            onChange={setFinisherMinutes}
          />
        )}
      </div>

      <section aria-labelledby="quick-preview" aria-busy={loading} className="grid gap-3 rounded-2xl border border-border/70 bg-surface-2/50 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 id="quick-preview" className="truncate text-[15px] leading-5 font-semibold">
              {preview?.title ?? "Your workout"}
            </h3>
            {preview && !empty && (
              <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                {preview.exercises.length} exercises · ~{preview.totalMinutes} min
              </p>
            )}
          </div>
          <Button type="button" variant="outline" size="sm" disabled={loading || needsMuscles} onClick={() => {
              setVariant((v) => v + 1);
              setSwaps([]);
            }}>
            <Shuffle aria-hidden /> Shuffle
          </Button>
        </div>

        {needsMuscles && <p className="text-sm text-muted-foreground">Pick at least one muscle.</p>}
        {!preview && !needsMuscles && !error && <p className="text-sm text-muted-foreground">Putting it together…</p>}
        {empty && <p className="text-sm">Nothing in this focus fits {place === "bodyweight" ? "bodyweight only" : "your equipment"}. Try another focus or place.</p>}

        {preview && !empty && (
          <ol className="grid gap-1">
            {preview.exercises.map((e) => (
              <li key={`${e.slot}-${e.name}`} className="flex min-h-11 items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] leading-5 font-medium">{e.name}</p>
                  <p className="flex items-center gap-2 text-[13px] leading-[18px] text-muted-foreground tabular-nums">
                    {e.detail}
                    {e.recovering && <Badge variant="warning">Recovering</Badge>}
                  </p>
                </div>
                {e.canSwap && (
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Swap ${e.name}`} disabled={loading} onClick={() => swap(e.slot)}>
                    <RefreshCw aria-hidden />
                  </Button>
                )}
              </li>
            ))}
            {preview.finisher && (
              <li className="flex min-h-11 items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] leading-5 font-medium">{preview.finisher.name}</p>
                  <p className="text-[13px] leading-[18px] text-muted-foreground tabular-nums">Finisher · {preview.finisher.minutes} min</p>
                </div>
              </li>
            )}
          </ol>
        )}

        {preview && (
          <div className="grid gap-1.5 text-[13px] leading-[18px] text-muted-foreground">
            {preview.short && !empty && <p>Only {preview.exercises.length} exercises fit this focus with {place === "bodyweight" ? "bodyweight only" : "your equipment"}.</p>}
            {preview.skippedRecovering.length > 0 && <p>Left out while still recovering: {preview.skippedRecovering.join(", ")}.</p>}
            {preview.recoveringIncluded.length > 0 && <p>Still recovering, kept because nothing else fitted: {preview.recoveringIncluded.join(", ")}. Go lighter today.</p>}
            {preview.finisherUnavailable && <p>No finisher of that kind fits {place === "bodyweight" ? "bodyweight only" : "your equipment"}.</p>}
            <p>Targets for each set are set when you start, from your history. {DISCLAIMER}</p>
          </div>
        )}
      </section>

      {error && (
        <StatusMessage tone="error" role="alert">
          {error}
        </StatusMessage>
      )}

      <div className="sticky bottom-0 -mx-4 -mb-4 border-t border-border/70 bg-card px-4 pt-3 pb-4">
        <Button type="button" size="xl" className="w-full" disabled={loading || starting || !preview || empty || needsMuscles} onClick={start}>
          <Play aria-hidden /> {starting ? "Starting…" : "Start"}
        </Button>
      </div>
    </>
  );
}
