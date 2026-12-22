"use client";

import { CircleAlert, CircleCheck, ShieldCheck, Upload } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { importHealthBatch } from "@/app/(app)/activity/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress";
import type { ImportSummary } from "@/lib/activity/aggregate";
import { toBatches } from "@/lib/activity/batches";
import { localISODate } from "@/lib/localDate";
import { addDays } from "@/lib/nutrition";
import type { WorkerMessage, WorkerRequest } from "@/workers/healthImport.worker";

type WorkerLike = Pick<Worker, "postMessage" | "terminate"> & { onmessage: ((e: MessageEvent<WorkerMessage>) => void) | null };

type State =
  | { step: "idle" }
  | { step: "reading"; fraction: number }
  | { step: "preview"; summary: ImportSummary }
  | { step: "importing"; done: number; total: number }
  | { step: "done"; workouts: number; days: number; weighIns: number }
  | { step: "error"; message: string };

const fmt = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });

const defaultWorker = (): WorkerLike => new Worker(new URL("../../workers/healthImport.worker.ts", import.meta.url), { type: "module" }) as WorkerLike;

export function HealthImport({ createWorker = defaultWorker }: { createWorker?: () => WorkerLike }) {
  const [state, setState] = useState<State>({ step: "idle" });
  const workerRef = useRef<WorkerLike | null>(null);

  const read = (file: File) => {
    workerRef.current?.terminate();
    const worker = createWorker();
    workerRef.current = worker;
    setState({ step: "reading", fraction: 0 });
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.kind === "progress") setState({ step: "reading", fraction: m.fraction });
      else {
        worker.terminate();
        setState(m.kind === "done" ? { step: "preview", summary: m.summary } : { step: "error", message: m.message });
      }
    };
    const today = localISODate();
    worker.postMessage({ file, minDate: addDays(today, -730), maxDate: addDays(today, 1) } satisfies WorkerRequest);
  };

  const upload = async (summary: ImportSummary) => {
    const batches = toBatches(summary);
    let workouts = 0;
    let weighIns = 0;
    for (let i = 0; i < batches.length; i++) {
      setState({ step: "importing", done: i, total: batches.length });
      const r = await importHealthBatch(batches[i]);
      if (!r.ok) return setState({ step: "error", message: r.error });
      workouts += r.workoutsAdded;
      weighIns += r.weighInsAdded;
    }
    setState({ step: "done", workouts, days: summary.dailyEnergy.length, weighIns });
  };

  return (
    <div className="grid gap-6">
      <ol className="divide-y divide-border/70 overflow-hidden rounded-2xl border border-border/70 bg-card text-sm text-muted-foreground shadow-card">
        <li className="px-4 py-3">1. On your iPhone open <span className="font-medium text-foreground">Health</span> → your picture → <span className="font-medium text-foreground">Export All Health Data</span>.</li>
        <li className="px-4 py-3">2. Save the <span className="font-medium text-foreground">export.zip</span> to Files (or AirDrop it to this computer).</li>
        <li className="px-4 py-3">3. Choose it below.</li>
      </ol>

      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success-text" aria-hidden />
        <span className="min-w-0">Your file is read on this device. Only daily active-energy totals, workouts and weigh-ins from the last two years are saved, never the file itself.</span>
      </p>

      {(state.step === "idle" || state.step === "error") && (
        <label className="group/drop grid cursor-pointer justify-items-center gap-3 rounded-2xl border border-dashed border-border-strong/50 px-6 py-8 text-center transition-colors duration-(--dur-fast) hover:bg-surface-2 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
          <span className="grid size-11 place-items-center rounded-full bg-surface-2 text-muted-foreground group-hover/drop:bg-surface-3" aria-hidden>
            <Upload className="size-5" />
          </span>
          <span className={buttonVariants()}>Choose export.zip</span>
          <span className="text-[13px] leading-[18px] text-muted-foreground">or export.xml</span>
          <input
            type="file"
            accept=".zip,.xml,application/zip,text/xml"
            className="sr-only"
            aria-label="Apple Health export file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) read(f);
              e.target.value = "";
            }}
          />
        </label>
      )}

      {state.step === "error" && (
        <p role="alert" className="flex items-start gap-2.5 rounded-xl bg-danger-soft p-3.5 text-sm">
          <CircleAlert className="mt-px size-[18px] shrink-0 text-danger-text" aria-hidden />
          <span className="min-w-0">{state.message}</span>
        </p>
      )}

      {state.step === "reading" && (
        <div className="grid gap-2 rounded-2xl border border-border/70 bg-card p-4 shadow-card" aria-live="polite">
          <p className="text-sm font-medium tabular-nums">Reading your export… {Math.round(state.fraction * 100)}%</p>
          <ProgressBar value={state.fraction} label="Reading export" />
          <p className="text-[13px] leading-[18px] text-muted-foreground">Large exports can take a minute. Keep this page open.</p>
        </div>
      )}

      {state.step === "preview" && (
        <div className="grid gap-4 rounded-2xl border border-border/70 bg-card p-4 shadow-card">
          <h2 className="text-base font-semibold">Found in your export</h2>
          {state.summary.range ? (
            <>
              {/* Value first, then its label (kept in this order in the DOM). */}
              <dl className="grid grid-cols-3 gap-3">
                {[
                  ["Workouts", state.summary.workouts.length],
                  ["Days of active energy", state.summary.dailyEnergy.length],
                  ["Weigh-ins", state.summary.weighIns.length],
                ].map(([k, v]) => (
                  <div key={k as string} className="grid min-w-0 content-start gap-1 rounded-xl bg-surface-2 p-3">
                    <dd className="type-stat">{v}</dd>
                    <dt className="text-[13px] leading-[18px] text-muted-foreground">{k}</dt>
                  </div>
                ))}
              </dl>
              <p className="text-sm text-muted-foreground">
                {fmt(state.summary.range.from)} – {fmt(state.summary.range.to)}. Importing again later is safe: nothing gets added twice, and your own weigh-ins are never overwritten.
              </p>
              <Button size="lg" onClick={() => upload(state.summary)}>
                Import
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">No workouts, active energy or weigh-ins from the last two years were found.</p>
          )}
          <Button variant="ghost" onClick={() => setState({ step: "idle" })}>
            Choose a different file
          </Button>
        </div>
      )}

      {state.step === "importing" && (
        <div className="grid gap-2 rounded-2xl border border-border/70 bg-card p-4 shadow-card">
          <p className="text-sm font-medium tabular-nums" aria-live="polite">
            Saving… batch {state.done + 1} of {state.total}
          </p>
          {/* Decorative: the line above already gives the count. */}
          <ProgressBar value={state.total > 0 ? state.done / state.total : 0} decorative />
        </div>
      )}

      {state.step === "done" && (
        <div className="grid gap-3 rounded-xl bg-success-soft p-4">
          <p className="flex items-center gap-2 text-base font-semibold">
            <CircleCheck className="size-5 shrink-0 text-success-text" aria-hidden /> Import complete
          </p>
          <p className="text-sm tabular-nums">
            {state.workouts} new workouts, {state.days} days of active energy, {state.weighIns} new weigh-ins.
          </p>
          <div className="flex flex-wrap gap-x-4 text-sm font-medium">
            <Link href="/activity" className="inline-flex min-h-11 items-center underline underline-offset-4">See activity</Link>
            <Link href="/progress" className="inline-flex min-h-11 items-center underline underline-offset-4">See calorie balance</Link>
          </div>
        </div>
      )}
    </div>
  );
}
