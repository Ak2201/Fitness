"use client";

import { AlertTriangle, CheckCircle2, FileUp, Undo2, Upload } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { SectionHeader } from "@/components/layout/SectionHeader";
import { Button, buttonVariants } from "@/components/ui/button";
import { IconTile } from "@/components/ui/icon-tile";
import { ProgressBar } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import { NativeSelect } from "@/components/ui/select";
import { StatGrid, StatTile } from "@/components/ui/stat";
import { StatusMessage } from "@/components/ui/status";
import { MUSCLES, type Muscle } from "@/lib/training/library";
import type { Units } from "@/lib/units";
import {
  buildImportPayload,
  chunkWorkouts,
  countFittingSets,
  LAYOUT_LABELS,
  MAX_FILE_BYTES,
  parseWorkoutCsv,
  type DateOrder,
  type ImportDistanceUnit,
  type ImportWeightUnit,
  type ParsedSet,
  type ParseResult,
} from "@/lib/workouts/csvImport";
import { createMatcher, guessCustomExercise, guessTrackingType, type ExerciseMatch, type LibraryExercise } from "@/lib/workouts/csvImportMatch";
import { TRACKING_LABELS, TRACKING_TYPES, type TrackingType } from "@/lib/workouts/tracking";
import { cn } from "@/lib/utils";
import { caption, cardSection, insetBlock } from "../../styles";
import { createImportExercises, importWorkoutBatch, undoImport } from "./actions";
import { formatImportDate } from "./format";

type Choice =
  | { kind: "slug"; slug: string }
  | { kind: "custom"; primaryMuscle: Muscle; trackingType: TrackingType; equipment: ReturnType<typeof guessCustomExercise>["equipment"]; mechanic: "compound" | "isolation" }
  | { kind: "skip" };

interface Totals {
  workouts: number;
  sets: number;
  alreadyThere: number;
  future: number;
  invalidSets: number;
}

type Stage =
  | { name: "choose" }
  | { name: "review" }
  | { name: "importing"; done: number; total: number }
  | { name: "done"; batchId: string; totals: Totals; undone: boolean }
  | { name: "failed"; batchId: string; totals: Totals; error: string };

const MUSCLE_LABEL = (m: Muscle) => (m === "lower_back" ? "Lower back" : m === "rear_delts" ? "Rear delts" : m[0].toUpperCase() + m.slice(1));
const customName = (name: string) => name.trim().slice(0, 80);
const canCreate = (name: string) => name.trim().length >= 2;
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function ImportFlow({ library, custom, units, timeZone }: { library: LibraryExercise[]; custom: LibraryExercise[]; units: Units; timeZone: string | null }) {
  const [stage, setStage] = useState<Stage>({ name: "choose" });
  const [fileName, setFileName] = useState<string | null>(null);
  const [text, setText] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [weightUnit, setWeightUnit] = useState<ImportWeightUnit>(units.weight);
  const [distanceUnit, setDistanceUnit] = useState<ImportDistanceUnit>(units.distance);
  const [dateOrder, setDateOrder] = useState<DateOrder>("dmy");
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [matches, setMatches] = useState<Record<string, ExerciseMatch>>({});
  const [undoState, setUndoState] = useState<{ pending: boolean; error: string | null }>({ pending: false, error: null });
  const inputRef = useRef<HTMLInputElement>(null);

  const zone = timeZone ?? (typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined);
  const matcher = useMemo(() => createMatcher([...custom, ...library]), [custom, library]);
  const nameOf = useMemo(() => new Map([...custom, ...library].map((e) => [e.slug, e.name])), [custom, library]);

  const parsed = useMemo(() => (text === null ? null : parseWorkoutCsv(text, { weightUnit, distanceUnit, dateOrder })), [text, weightUnit, distanceUnit, dateOrder]);
  const result: ParseResult | null = parsed && parsed.ok ? parsed : null;

  // Sets per name, for guessing how a new custom exercise is measured.
  const setsByName = useMemo(() => {
    const m = new Map<string, ParsedSet[]>();
    for (const w of result?.workouts ?? []) for (const e of w.exercises) m.set(e.name, [...(m.get(e.name) ?? []), ...e.sets]);
    return m;
  }, [result]);

  const onFile = async (file: File | undefined) => {
    setFileError(null);
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return setFileError("That file is over 20 MB. Export a shorter date range and try again.");
    let content: string;
    try {
      content = await file.text();
    } catch {
      return setFileError("Couldn't read that file. Please try again.");
    }
    const first = parseWorkoutCsv(content, { weightUnit, distanceUnit, dateOrder });
    if (!first.ok) {
      setText(null);
      return setFileError(first.error);
    }
    const nextMatches: Record<string, ExerciseMatch> = {};
    const nextChoices: Record<string, Choice> = {};
    const sets = new Map<string, ParsedSet[]>();
    for (const w of first.workouts) for (const e of w.exercises) sets.set(e.name, [...(sets.get(e.name) ?? []), ...e.sets]);
    for (const { name } of first.exerciseNames) {
      const m = matcher.match(name);
      nextMatches[name] = m;
      nextChoices[name] = m.slug ? { kind: "slug", slug: m.slug } : { kind: "custom", ...guessCustomExercise(name, sets.get(name) ?? []) };
    }
    setFileName(file.name);
    setText(content);
    setMatches(nextMatches);
    setChoices(nextChoices);
    setStage({ name: "review" });
  };

  const slugFor = (resolved: Record<string, string>) => (name: string) => {
    const c = choices[name];
    if (!c || c.kind === "skip") return null;
    return c.kind === "slug" ? c.slug : (resolved[name] ?? null);
  };
  const typeBySlug = useMemo(() => new Map([...custom, ...library].map((e) => [e.slug, e.trackingType])), [custom, library]);

  // Placeholder slugs for exercises still to be created, so the preview counts are right.
  const preview = useMemo(() => {
    if (!result) return null;
    const pending: Record<string, string> = {};
    const pendingTypes = new Map<string, TrackingType>();
    Object.entries(choices).forEach(([name, c], i) => {
      if (c.kind === "custom" && canCreate(name)) {
        pending[name] = `new-${i}`;
        pendingTypes.set(`new-${i}`, c.trackingType);
      }
    });
    const payload = buildImportPayload(result.workouts, slugFor(pending), zone);
    return { ...payload, ...countFittingSets(payload.workouts, (slug) => typeBySlug.get(slug) ?? pendingTypes.get(slug)) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, choices, zone, typeBySlug]);

  // A retry keeps the same batch id, so "Undo this import" covers every part; parts already saved are skipped.
  const runImport = async (retryBatchId?: string) => {
    if (!result) return;
    const batchId = retryBatchId ?? crypto.randomUUID();
    const totals: Totals = { workouts: 0, sets: 0, alreadyThere: 0, future: 0, invalidSets: 0 };
    setStage({ name: "importing", done: 0, total: 1 });

    // 1. Custom exercises for the names the user chose to keep.
    const usedNames = new Set(result.workouts.flatMap((w) => w.exercises.map((e) => e.name)));
    const toCreate = Object.entries(choices).flatMap(([name, c]) =>
      c.kind === "custom" && usedNames.has(name) && canCreate(name)
        ? [{ name: customName(name), primaryMuscle: c.primaryMuscle, equipment: c.equipment, mechanic: c.mechanic, trackingType: c.trackingType }]
        : [],
    );
    const createdSlugs: Record<string, string> = {};
    for (let i = 0; i < toCreate.length; i += 200) {
      const created = await createImportExercises({ exercises: toCreate.slice(i, i + 200) });
      if (!created.ok) return setStage({ name: "failed", batchId, totals, error: created.error });
      Object.assign(createdSlugs, created.slugs);
    }
    const resolved = Object.fromEntries(Object.keys(choices).flatMap((name) => (createdSlugs[customName(name)] ? [[name, createdSlugs[customName(name)]]] : [])));

    // 2. Workouts in batches.
    const payload = buildImportPayload(result.workouts, slugFor(resolved), zone);
    const batches = chunkWorkouts(payload.workouts);
    for (const [i, workouts] of batches.entries()) {
      setStage({ name: "importing", done: i, total: batches.length });
      const r = await importWorkoutBatch({ batchId, workouts });
      if (!r.ok) return setStage({ name: "failed", batchId, totals, error: r.error });
      totals.workouts += r.workouts;
      totals.sets += r.sets;
      totals.alreadyThere += r.alreadyThere;
      totals.future += r.future;
      totals.invalidSets += r.invalidSets;
    }
    totals.invalidSets += Math.max(0, payload.skippedSets - countSkippedByChoice());
    setStage({ name: "done", batchId, totals, undone: false });
  };

  // Sets the user chose to skip aren't "couldn't import"; only limit drops are.
  const countSkippedByChoice = () => {
    let n = 0;
    for (const w of result?.workouts ?? []) for (const e of w.exercises) if (choices[e.name]?.kind === "skip" || (choices[e.name]?.kind === "custom" && !canCreate(e.name))) n += e.sets.length;
    return n;
  };

  const undo = async (batchId: string) => {
    setUndoState({ pending: true, error: null });
    const r = await undoImport({ batchId });
    if (!r.ok) return setUndoState({ pending: false, error: r.error });
    setUndoState({ pending: false, error: null });
    setStage((s) => (s.name === "done" || s.name === "failed" ? { name: "done", batchId: s.batchId, undone: true, totals: { ...s.totals, workouts: r.deleted } } : s));
  };

  const reset = () => {
    setText(null);
    setFileName(null);
    setChoices({});
    setMatches({});
    setUndoState({ pending: false, error: null });
    setStage({ name: "choose" });
    if (inputRef.current) inputRef.current.value = "";
  };

  // ------------------------------------------------------------------------------------------
  if (stage.name === "importing") {
    return (
      <section className={cardSection} aria-labelledby="import-progress-h">
        <SectionHeader id="import-progress-h" title="Importing…" />
        <ProgressBar value={stage.total ? stage.done / stage.total : 0} label="Import progress" />
        <p role="status" className={caption}>
          {stage.total > 1 ? `Saving part ${Math.min(stage.done + 1, stage.total)} of ${stage.total}. Keep this page open.` : "Saving your workouts. Keep this page open."}
        </p>
      </section>
    );
  }

  if (stage.name === "done" || stage.name === "failed") {
    const t = stage.totals;
    const failed = stage.name === "failed";
    const undone = stage.name === "done" && stage.undone;
    return (
      <section className={cardSection} aria-labelledby="import-done-h">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile size="lg" tone={failed ? "danger" : "success"}>
            {failed ? <AlertTriangle /> : <CheckCircle2 />}
          </IconTile>
          <SectionHeader id="import-done-h" title={failed ? "Import stopped" : undone ? "Import undone" : "Import finished"} />
        </div>
        {failed && (
          <StatusMessage tone="error" role="alert">
            {stage.error}
          </StatusMessage>
        )}
        {undone ? (
          <p role="status" className="text-sm">
            Removed {plural(t.workouts, "imported workout")}. Custom exercises it created stay in your library.
          </p>
        ) : (
          <>
            <StatGrid cols={2} aria-label="Import results">
              <StatTile label="Workouts added" value={t.workouts.toLocaleString("en-US")} />
              <StatTile label="Sets added" value={t.sets.toLocaleString("en-US")} />
              <StatTile label="Already in your history" value={t.alreadyThere.toLocaleString("en-US")} hint="Same start time and name: left as they were." />
              <StatTile label="Sets left out" value={t.invalidSets.toLocaleString("en-US")} hint="Missing values or over 20 sets per exercise." />
            </StatGrid>
            {t.future > 0 && <p className={caption}>{plural(t.future, "workout")} dated in the future were left out.</p>}
          </>
        )}
        <div className="grid gap-3">
          {!undone && t.workouts > 0 && (
            <Link href="/workout/history" className={cn(buttonVariants({ size: "lg" }), "w-full")}>
              See your workouts
            </Link>
          )}
          {!undone && (failed || t.workouts > 0) && (
            <Button variant="destructive" size="lg" className="w-full" onClick={() => undo(stage.batchId)} disabled={undoState.pending}>
              <Undo2 aria-hidden /> {undoState.pending ? "Undoing…" : "Undo this import"}
            </Button>
          )}
          {failed && (
            <Button variant="secondary" size="lg" className="w-full" onClick={() => runImport(stage.batchId)}>
              Try again
            </Button>
          )}
          <Button variant="ghost" size="lg" className="w-full" onClick={reset}>
            Import another file
          </Button>
        </div>
        {undoState.error && (
          <StatusMessage tone="error" role="alert">
            {undoState.error}
          </StatusMessage>
        )}
      </section>
    );
  }

  return (
    <>
      <section className={cardSection} aria-labelledby="import-file-h">
        <div className="flex min-w-0 items-center gap-3">
          <IconTile size="lg">
            <FileUp />
          </IconTile>
          <SectionHeader id="import-file-h" title="Choose your export file" />
        </div>
        <p className="text-sm text-muted-foreground">
          In your old app, export your workouts as a CSV file, then pick it here. The file is read on this device and never uploaded: only the workouts you confirm are saved to your account.
        </p>
        <input
          ref={inputRef}
          id="import-file"
          type="file"
          accept=".csv,text/csv,text/plain"
          className="sr-only"
          onChange={(e) => onFile(e.target.files?.[0])}
          aria-describedby={fileError ? "import-file-error" : undefined}
        />
        <label htmlFor="import-file" className={cn(buttonVariants({ variant: stage.name === "review" ? "outline" : "default", size: "lg" }), "w-full cursor-pointer has-focus-visible:outline-2")}>
          <Upload aria-hidden /> {fileName ? "Choose a different file" : "Choose CSV file"}
        </label>
        {fileName && result && (
          <p className={cn(caption, "break-words")}>
            {fileName}: {LAYOUT_LABELS[result.layout]}
            {result.delimiter === ";" ? ", semicolon separated" : ""}.
          </p>
        )}
        {fileError && (
          <StatusMessage tone="error" role="alert" id="import-file-error">
            {fileError}
          </StatusMessage>
        )}
      </section>

      {stage.name === "review" && result && (
        <>
          {(result.needs.weightUnit || result.needs.distanceUnit || result.needs.dateOrder) && (
            <section className={cardSection} aria-labelledby="import-units-h">
              <SectionHeader id="import-units-h" title="About this file" />
              {result.needs.weightUnit && (
                <div className="grid gap-2">
                  <p id="import-weight-unit" className="text-sm font-medium">
                    Weights in this file are in
                  </p>
                  <Segmented
                    labelledBy="import-weight-unit"
                    value={weightUnit}
                    onChange={setWeightUnit}
                    options={[
                      { value: "kg", label: "kg" },
                      { value: "lb", label: "lb" },
                    ]}
                  />
                </div>
              )}
              {result.needs.distanceUnit && (
                <div className="grid gap-2">
                  <p id="import-distance-unit" className="text-sm font-medium">
                    Distances in this file are in
                  </p>
                  <Segmented
                    labelledBy="import-distance-unit"
                    value={distanceUnit}
                    onChange={setDistanceUnit}
                    options={[
                      { value: "km", label: "km" },
                      { value: "mi", label: "mi" },
                      { value: "m", label: "m" },
                    ]}
                  />
                </div>
              )}
              {result.needs.dateOrder && (
                <div className="grid gap-2">
                  <p id="import-date-order" className="text-sm font-medium">
                    Dates like 03/04/2024 mean
                  </p>
                  <Segmented
                    labelledBy="import-date-order"
                    value={dateOrder}
                    onChange={setDateOrder}
                    options={[
                      { value: "dmy", label: "3 April" },
                      { value: "mdy", label: "March 4" },
                    ]}
                  />
                </div>
              )}
            </section>
          )}

          <ExerciseReview
            names={result.exerciseNames}
            matches={matches}
            choices={choices}
            setChoice={(name, c) => setChoices((prev) => ({ ...prev, [name]: c }))}
            library={library}
            custom={custom}
            nameOf={nameOf}
            setsByName={setsByName}
          />

          {preview && (
            <section className={cardSection} aria-labelledby="import-preview-h">
              <SectionHeader id="import-preview-h" title="Ready to import" />
              <StatGrid cols={2} aria-label="What will be imported">
                <StatTile label="Workouts" value={preview.workouts.length.toLocaleString("en-US")} />
                <StatTile label="Sets" value={preview.fit.toLocaleString("en-US")} />
              </StatGrid>
              <ul className={cn(caption, "grid list-disc gap-1 pl-5")}>
                {result.firstDate && result.lastDate && (
                  <li>
                    From {formatImportDate(result.firstDate)} to {formatImportDate(result.lastDate)}.
                  </li>
                )}
                {preview.skippedSets > 0 && <li>{plural(preview.skippedSets, "set")} left out (skipped exercises or over the limits).</li>}
                {preview.unfit > 0 && <li>{plural(preview.unfit, "set")} don&apos;t fit how the chosen exercise is measured and will be left out.</li>}
                {result.duplicateSets > 0 && <li>{plural(result.duplicateSets, "repeated row")} counted once.</li>}
                {result.skippedRows > 0 && <li>{plural(result.skippedRows, "row")} without a date, exercise or values ignored.</li>}
                <li>Workouts already in your history (same start and name) are skipped, so importing twice is safe.</li>
              </ul>
              <Button size="lg" className="w-full" onClick={() => runImport()} disabled={preview.workouts.length === 0}>
                Import {plural(preview.workouts.length, "workout")}
              </Button>
            </section>
          )}
        </>
      )}
    </>
  );
}

function ExerciseReview({
  names,
  matches,
  choices,
  setChoice,
  library,
  custom,
  nameOf,
  setsByName,
}: {
  names: { name: string; sets: number }[];
  matches: Record<string, ExerciseMatch>;
  choices: Record<string, Choice>;
  setChoice: (name: string, c: Choice) => void;
  library: LibraryExercise[];
  custom: LibraryExercise[];
  nameOf: Map<string, string>;
  setsByName: Map<string, ParsedSet[]>;
}) {
  const typeBySlug = new Map([...custom, ...library].map((e) => [e.slug, e.trackingType]));
  const attention = names.filter((n) => matches[n.name]?.kind === "fuzzy" || matches[n.name]?.kind === "none");
  const matched = names.filter((n) => !attention.includes(n));
  const row = (n: { name: string; sets: number }, i: number) => (
    <ExerciseRow
      key={n.name}
      index={i}
      name={n.name}
      sets={n.sets}
      match={matches[n.name]}
      choice={choices[n.name]}
      onChange={(c) => setChoice(n.name, c)}
      library={library}
      custom={custom}
      nameOf={nameOf}
      typeOf={(slug) => typeBySlug.get(slug)}
      fileType={guessTrackingType(setsByName.get(n.name) ?? [])}
      guess={() => guessCustomExercise(n.name, setsByName.get(n.name) ?? [])}
    />
  );
  return (
    <section className={cardSection} aria-labelledby="import-exercises-h">
      <SectionHeader id="import-exercises-h" title="Match your exercises" />
      <p className="text-sm text-muted-foreground">
        {attention.length
          ? `${plural(attention.length, "name")} need a look: confirm the suggestion, pick another exercise, create it as your own, or skip it.`
          : "Every exercise name matched one of ours. You can still change any of them."}
      </p>
      {attention.length > 0 && <ul className="grid gap-3">{attention.map((n, i) => row(n, i))}</ul>}
      {matched.length > 0 && (
        <details className={cn(insetBlock, "group")} open={attention.length === 0 && matched.length <= 8}>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">{plural(matched.length, "name")} matched automatically</summary>
          <ul className="mt-2 grid gap-3">{matched.map((n, i) => row(n, attention.length + i))}</ul>
        </details>
      )}
    </section>
  );
}

function ExerciseRow({
  index,
  name,
  sets,
  match,
  choice,
  onChange,
  library,
  custom,
  nameOf,
  typeOf,
  fileType,
  guess,
}: {
  index: number;
  name: string;
  sets: number;
  match: ExerciseMatch | undefined;
  choice: Choice | undefined;
  onChange: (c: Choice) => void;
  library: LibraryExercise[];
  custom: LibraryExercise[];
  nameOf: Map<string, string>;
  typeOf: (slug: string) => TrackingType | undefined;
  fileType: TrackingType;
  guess: () => ReturnType<typeof guessCustomExercise>;
}) {
  const chosenType = choice?.kind === "slug" ? typeOf(choice.slug) : undefined;
  const id = `import-ex-${index}`;
  const value = !choice ? "skip" : choice.kind === "slug" ? `slug:${choice.slug}` : choice.kind;
  const status =
    match?.kind === "fuzzy" ? `Suggested (${Math.round(match.confidence * 100)}% similar)` : match?.kind === "none" ? "No match found" : "Matched";
  const statusTone = match?.kind === "none" ? "text-warning-text" : match?.kind === "fuzzy" ? "text-brand-text" : "text-success-text";
  const set = (v: string) => {
    if (v === "skip") onChange({ kind: "skip" });
    else if (v === "custom") onChange({ kind: "custom", ...guess() });
    else onChange({ kind: "slug", slug: v.slice(5) });
  };
  return (
    <li className="grid min-w-0 gap-2 rounded-xl border border-border/70 p-3">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="min-w-0 text-[15px] leading-5 font-medium break-words">{name}</p>
        <p className="shrink-0 text-[13px] leading-[18px] text-muted-foreground">{plural(sets, "set")}</p>
      </div>
      <p className={cn("text-[13px] leading-[18px] font-medium", statusTone)}>{status}</p>
      <label htmlFor={id} className="sr-only">
        Exercise for {name}
      </label>
      <NativeSelect id={id} value={value} onChange={(e) => set(e.target.value)}>
        {match?.slug && <option value={`slug:${match.slug}`}>{nameOf.get(match.slug) ?? match.slug}</option>}
        <option value="custom">Create as custom exercise</option>
        <option value="skip">Skip this exercise</option>
        {custom.length > 0 && (
          <optgroup label="Your exercises">
            {custom.filter((e) => e.slug !== match?.slug).map((e) => (
              <option key={e.slug} value={`slug:${e.slug}`}>
                {e.name}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label="Exercise library">
          {library.filter((e) => e.slug !== match?.slug).map((e) => (
            <option key={e.slug} value={`slug:${e.slug}`}>
              {e.name}
            </option>
          ))}
        </optgroup>
      </NativeSelect>
      {choice?.kind === "custom" && (
        <div className="grid min-w-0 gap-2 sm:grid-cols-2">
          <div className="grid min-w-0 gap-1">
            <label htmlFor={`${id}-muscle`} className="text-[13px] font-medium text-muted-foreground">
              Main muscle
            </label>
            <NativeSelect id={`${id}-muscle`} value={choice.primaryMuscle} onChange={(e) => onChange({ ...choice, primaryMuscle: e.target.value as Muscle })}>
              {MUSCLES.map((m) => (
                <option key={m} value={m}>
                  {MUSCLE_LABEL(m)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="grid min-w-0 gap-1">
            <label htmlFor={`${id}-tracking`} className="text-[13px] font-medium text-muted-foreground">
              Measured by
            </label>
            <NativeSelect id={`${id}-tracking`} value={choice.trackingType} onChange={(e) => onChange({ ...choice, trackingType: e.target.value as TrackingType })}>
              {TRACKING_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TRACKING_LABELS[t].name}
                </option>
              ))}
            </NativeSelect>
          </div>
        </div>
      )}
      {chosenType && chosenType !== fileType && (
        <p className="text-[13px] leading-[18px] text-warning-text">
          This exercise is measured by {TRACKING_LABELS[chosenType].name.toLowerCase()}, but the file has {TRACKING_LABELS[fileType].name.toLowerCase()}. Values it
          doesn&apos;t use are left out.
        </p>
      )}
      {choice?.kind === "custom" && name.trim().length < 2 && <p className="text-[13px] text-danger-text">This name is too short to create. Pick an exercise or skip it.</p>}
    </li>
  );
}
