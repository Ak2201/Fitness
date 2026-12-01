"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Trophy } from "lucide-react";
import { formatDistance, formatDuration, formatNumber, formatVolume, formatWeight, M_PER_MI, displayWeight, type Units } from "@/lib/units";
import type { ExercisePoint } from "@/lib/workouts/exerciseStats";
import { EXERCISE_TABS, setE1RM, type DetailSession, type ExerciseRecords, type ExerciseTab, type RecordEntry } from "@/lib/workouts/exerciseDetail";
import type { SetType } from "@/lib/workouts/records";
import { formatSet, TRACKING_FIELDS, type TrackingType } from "@/lib/workouts/tracking";
import { cn } from "@/lib/utils";
import { ExerciseChart } from "./ExerciseChart";

const TAB_LABELS: Record<ExerciseTab, string> = { summary: "Summary", history: "History", records: "Records", howto: "How-to" };

const fmtDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const SET_LABEL: Record<SetType, string> = { warmup: "W", normal: "", drop: "D", failure: "F" };
const SET_COLOR: Record<SetType, string> = {
  warmup: "text-amber-600 dark:text-amber-400",
  normal: "text-muted-foreground",
  drop: "text-violet-600 dark:text-violet-400",
  failure: "text-red-600 dark:text-red-400",
};

export interface RecordRow {
  label: string;
  value: string;
  entry: RecordEntry;
  set: string | null;
}

/** The records that apply to a tracking type, as rows in the user's units. */
export function recordRows(r: ExerciseRecords, type: TrackingType, units: Units): RecordRow[] {
  const f = TRACKING_FIELDS[type];
  const w = (kg: number, sign?: "+" | "-") => formatWeight(kg, units.weight, { sign });
  const pace = (secPerKm: number) => `${formatDuration(units.distance === "km" ? secPerKm : (secPerKm * M_PER_MI) / 1000)} /${units.distance}`;
  const dist = (m: number) => formatDistance(m, units.distance, f.distance ?? "long");
  const rows: [string, RecordEntry | null, (v: number) => string][] = [
    [type === "weighted_bodyweight" ? "Most added weight" : "Heaviest weight", r.heaviestKg, (v) => w(v, type === "weighted_bodyweight" ? "+" : undefined)],
    ["Best estimated 1RM", r.bestE1RM, (v) => w(v)],
    ["Best set volume", r.bestSetVolumeKg, (v) => formatVolume(v, units.weight)],
    ["Best workout volume", r.bestSessionVolumeKg, (v) => formatVolume(v, units.weight)],
    ["Least assistance", r.leastAssistKg, (v) => (v > 0 ? w(v, "-") : "None")],
    ["Most reps in a set", r.mostReps, (v) => `${v} reps`],
    ["Most reps in a workout", r.bestSessionReps, (v) => `${v} reps`],
    ["Longest distance", r.longestDistanceM, dist],
    ["Most distance in a workout", r.bestSessionDistanceM, dist],
    ["Best pace", r.bestPaceSecPerKm, pace],
    ["Longest time", r.longestSeconds, formatDuration],
    ["Most time in a workout", r.bestSessionSeconds, formatDuration],
  ];
  return rows
    .filter((x): x is [string, RecordEntry, (v: number) => string] => x[1] !== null)
    .map(([label, entry, show]) => ({ label, value: show(entry.value), entry, set: entry.set ? formatSet(type, entry.set, units) : null }));
}

/** Exercise page: Summary (charts), History (every session's sets), Records and How-to. */
export function ExerciseTabs({
  initialTab = "summary",
  name,
  type,
  units,
  points,
  sessions,
  records,
  instructions,
}: {
  initialTab?: ExerciseTab;
  name: string;
  type: TrackingType;
  units: Units;
  points: ExercisePoint[];
  sessions: DetailSession[];
  records: ExerciseRecords;
  instructions: readonly string[];
}) {
  const [tab, setTab] = useState<ExerciseTab>(initialTab);
  const base = useId();
  const rows = recordRows(records, type, units);
  const tabs = EXERCISE_TABS.filter((t) => t !== "howto" || instructions.length > 0);

  const choose = (t: ExerciseTab) => {
    setTab(t);
    try {
      const url = new URL(window.location.href);
      if (t === "summary") url.searchParams.delete("tab");
      else url.searchParams.set("tab", t);
      window.history.replaceState(window.history.state, "", url);
    } catch {
      // Not important: the tab still changes.
    }
  };

  return (
    <div className="grid gap-4">
      <div role="tablist" aria-label="Exercise details" className="flex gap-1 rounded-lg bg-muted p-1">
        {tabs.map((t, i) => (
          <button
            key={t}
            id={`${base}-tab-${t}`}
            role="tab"
            type="button"
            aria-selected={tab === t}
            aria-controls={`${base}-panel-${t}`}
            tabIndex={tab === t ? 0 : -1}
            onClick={() => choose(t)}
            onKeyDown={(e) => {
              if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
              const next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
              choose(next);
              document.getElementById(`${base}-tab-${next}`)?.focus();
            }}
            className={cn("h-9 flex-1 rounded-md text-sm font-medium transition-colors", tab === t ? "bg-background shadow-sm" : "text-muted-foreground")}
          >
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      <div role="tabpanel" id={`${base}-panel-${tab}`} aria-labelledby={`${base}-tab-${tab}`} tabIndex={0} className="focus:outline-none">
        {tab === "summary" && (
          <div className="grid gap-4">
            {rows.length > 0 && (
              <div className="grid grid-cols-3 gap-3">
                {rows.slice(0, 3).map((r) => (
                  <div key={r.label} className="rounded-xl border bg-card p-3">
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <Trophy className="size-3 shrink-0 text-amber-500" aria-hidden /> {r.label}
                    </p>
                    <p className="text-base font-semibold tabular-nums">{r.value}</p>
                  </div>
                ))}
              </div>
            )}
            <section className="grid gap-3 rounded-xl border bg-card p-4">
              <h2 className="font-semibold">Progress</h2>
              <ExerciseChart points={points} name={name} trackingType={type} units={units} />
            </section>
          </div>
        )}

        {tab === "history" &&
          (sessions.length ? (
            <ul className="grid gap-3">
              {sessions.map((s) => {
                let n = 0;
                return (
                  <li key={s.workoutId} className="rounded-xl border bg-card p-3">
                    <Link href={`/workout/history/${s.workoutId}`} className="block hover:underline">
                      <span className="font-medium">{s.workoutName}</span>
                    </Link>
                    <p className="text-xs text-muted-foreground">{fmtDate(s.date)}</p>
                    <ol className="mt-2 grid gap-1 text-sm tabular-nums">
                      {s.sets.map((x) => {
                        if (x.setType !== "warmup") n++;
                        const label = x.setType === "normal" ? String(n) : SET_LABEL[x.setType];
                        const e1 = x.setType === "warmup" ? null : setE1RM(type, x);
                        return (
                          <li key={x.setNumber} className="flex items-center gap-3">
                            <span className={cn("w-5 text-center font-bold", SET_COLOR[x.setType])}>{label}</span>
                            <span className="flex-1">{formatSet(type, x, units)}</span>
                            {e1 !== null && <span className="text-xs text-muted-foreground">1RM {formatNumber(displayWeight(e1, units.weight), 1)}</span>}
                          </li>
                        );
                      })}
                    </ol>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted-foreground">No sets logged yet.</p>
          ))}

        {tab === "records" &&
          (rows.length ? (
            <div className="grid gap-4">
              <ul className="divide-y overflow-hidden rounded-xl border bg-card text-sm">
                {rows.map((r) => (
                  <li key={r.label} className="flex items-center gap-3 px-4 py-2.5">
                    <span className="flex-1">
                      <span className="block font-medium">{r.label}</span>
                      <Link href={`/workout/history/${r.entry.workoutId}`} className="text-xs text-muted-foreground hover:underline">
                        {fmtDate(r.entry.date)}
                        {r.set && ` · ${r.set}`}
                      </Link>
                    </span>
                    <span className="font-semibold tabular-nums">{r.value}</span>
                  </li>
                ))}
              </ul>
              {records.repRecords.length > 0 && (
                <section className="grid gap-2">
                  <h2 className="font-semibold">Rep records</h2>
                  <p className="text-xs text-muted-foreground">The heaviest weight you&apos;ve lifted for at least this many reps.</p>
                  <table className="w-full overflow-hidden rounded-xl border bg-card text-left text-sm tabular-nums">
                    <thead className="text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2 font-medium">Reps</th>
                        <th className="px-4 py-2 font-medium">Best weight</th>
                        <th className="px-4 py-2 font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {records.repRecords.map((r) => (
                        <tr key={r.reps} className="border-t">
                          <td className="px-4 py-2">{r.reps}</td>
                          <td className="px-4 py-2 font-medium">
                            {formatWeight(r.weightKg, units.weight, { sign: type === "weighted_bodyweight" ? "+" : undefined })}
                            {(r.set.reps ?? 0) > r.reps && <span className="font-normal text-muted-foreground"> (× {r.set.reps})</span>}
                          </td>
                          <td className="px-4 py-2">
                            <Link href={`/workout/history/${r.workoutId}`} className="hover:underline">
                              {new Date(`${r.date}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" })}
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}
              <p className="text-xs text-muted-foreground">Warm-up sets don&apos;t count toward records.</p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Records show up after you log this exercise.</p>
          ))}

        {tab === "howto" && (
          <ol className="list-decimal space-y-2 pl-5 text-sm">
            {instructions.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
