"use client";

import { CircleCheck, FileArchive, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { importHealthBatch } from "@/app/(app)/activity/actions";
import { Button } from "@/components/ui/button";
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
    <div className="grid gap-5">
      <ol className="grid gap-1 rounded-xl border bg-card p-4 text-sm text-muted-foreground">
        <li>1. On your iPhone open <span className="font-medium text-foreground">Health</span> → your picture → <span className="font-medium text-foreground">Export All Health Data</span>.</li>
        <li>2. Save the <span className="font-medium text-foreground">export.zip</span> to Files (or AirDrop it to this computer).</li>
        <li>3. Choose it below.</li>
      </ol>

      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-600" aria-hidden />
        Your file is read on this device. Only daily active-energy totals, workouts and weigh-ins from the last two years are saved, never the file itself.
      </p>

      {(state.step === "idle" || state.step === "error") && (
        <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed bg-background/60 p-8 text-center transition-colors hover:bg-muted/40 has-focus-visible:ring-3 has-focus-visible:ring-ring/50">
          <FileArchive className="size-8 text-muted-foreground" aria-hidden />
          <span className="font-medium">Choose export.zip</span>
          <span className="text-sm text-muted-foreground">or export.xml</span>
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
        <p role="alert" className="text-sm text-destructive">
          {state.message}
        </p>
      )}

      {state.step === "reading" && (
        <div className="grid gap-2" aria-live="polite">
          <p className="text-sm font-medium">Reading your export… {Math.round(state.fraction * 100)}%</p>
          <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Reading export" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.fraction * 100)}>
            <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${state.fraction * 100}%` }} />
          </div>
          <p className="text-xs text-muted-foreground">Large exports can take a minute. Keep this page open.</p>
        </div>
      )}

      {state.step === "preview" && (
        <div className="grid gap-4 rounded-xl border bg-card p-4">
          <h2 className="font-semibold">Found in your export</h2>
          {state.summary.range ? (
            <>
              <dl className="grid grid-cols-3 gap-3 text-center">
                {[
                  ["Workouts", state.summary.workouts.length],
                  ["Days of active energy", state.summary.dailyEnergy.length],
                  ["Weigh-ins", state.summary.weighIns.length],
                ].map(([k, v]) => (
                  <div key={k as string} className="rounded-lg bg-muted/60 p-2">
                    <dd className="text-xl font-semibold tabular-nums">{v}</dd>
                    <dt className="text-xs text-muted-foreground">{k}</dt>
                  </div>
                ))}
              </dl>
              <p className="text-sm text-muted-foreground">
                {fmt(state.summary.range.from)} – {fmt(state.summary.range.to)}. Importing again later is safe: nothing gets added twice, and your own weigh-ins are never overwritten.
              </p>
              <Button className="h-12" onClick={() => upload(state.summary)}>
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
        <p className="text-sm font-medium" aria-live="polite">
          Saving… batch {state.done + 1} of {state.total}
        </p>
      )}

      {state.step === "done" && (
        <div className="grid gap-3 rounded-xl border border-emerald-600/40 bg-emerald-600/5 p-4">
          <p className="flex items-center gap-2 font-semibold">
            <CircleCheck className="size-5 text-emerald-600" aria-hidden /> Import complete
          </p>
          <p className="text-sm">
            {state.workouts} new workouts, {state.days} days of active energy, {state.weighIns} new weigh-ins.
          </p>
          <div className="flex gap-3 text-sm font-medium">
            <Link href="/activity" className="text-primary underline underline-offset-4">See activity</Link>
            <Link href="/progress" className="text-primary underline underline-offset-4">See calorie balance</Link>
          </div>
        </div>
      )}
    </div>
  );
}
