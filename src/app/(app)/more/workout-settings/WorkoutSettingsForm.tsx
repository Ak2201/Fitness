"use client";

import { useId, useState, useTransition, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { NativeSelect } from "@/components/ui/select";
import { StatusMessage } from "@/components/ui/status";
import { StickyActionBar } from "@/components/layout/StickyActionBar";
import { formatNumber, type WeightUnit } from "@/lib/units";
import { PLATE_SETS } from "@/lib/workouts/plates";
import { DEFAULT_WORKOUT_SETTINGS, workoutSettingsInputSchema, type WorkoutSettings } from "@/lib/workouts/settings";
import {
  addListValue,
  LIST_LIMITS,
  moveItem,
  parseListValue,
  restChoices,
  restLabel,
  WARMUP_REP_CHOICES,
  WARMUP_STEP_LIMITS,
  warmupPercentChoices,
  warmupPercentLabel,
} from "@/lib/workouts/settingsEdit";
import { cn } from "@/lib/utils";
import { caption, cardSection, fieldErrorText } from "../styles";
import { saveWorkoutSettings } from "./actions";

type Step = { key: number; percent: number; reps: number };
type Message = { ok: boolean; text: string } | null;

const sectionTitle = "text-base font-semibold";
const rowLabel = "text-[15px] leading-5 font-medium";

/** A labelled on/off row (checkbox with role="switch"); the whole row is the 44 px+ target. */
function SwitchRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex min-h-12 cursor-pointer items-center gap-3 py-1">
      <span className="min-w-0 flex-1">
        <span className={cn("block", rowLabel)}>{label}</span>
        {hint && <span className={cn("block", caption)}>{hint}</span>}
      </span>
      <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-6 shrink-0 rounded-[6px] accent-(--brand)" />
    </label>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={cardSection}>
      <div className="grid gap-1">
        <h2 id={id} className={sectionTitle}>
          {title}
        </h2>
        {hint && <p className={caption}>{hint}</p>}
      </div>
      {children}
    </section>
  );
}

function RestSelect({ id, label, hint, value, onChange, sameAsDefault }: { id: string; label: string; hint?: string; value: number | null; onChange: (v: number | null) => void; sameAsDefault?: boolean }) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className={rowLabel}>
        {label}
      </label>
      {hint && <p className={caption}>{hint}</p>}
      <NativeSelect id={id} value={value === null ? "" : String(value)} onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}>
        {sameAsDefault && <option value="">Same as default rest</option>}
        {restChoices(value).map((s) => (
          <option key={s} value={s}>
            {restLabel(s)}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

/** Plate or bar list for one unit: values as removable chips, plus a field to add one. */
function WeightList({
  kind,
  unit,
  list,
  onChange,
}: {
  kind: "plate" | "bar";
  unit: WeightUnit;
  list: number[];
  onChange: (list: number[]) => void;
}) {
  const inputId = useId();
  const errorId = useId();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { min, max } = LIST_LIMITS[kind];
  const noun = kind === "plate" ? "plate" : "bar";

  const add = () => {
    const n = parseListValue(text);
    if (n === null) return setError("Enter a number, like 2.5.");
    const r = addListValue(list, n, { kind });
    if (!r.ok) return setError(r.error);
    setError(null);
    setText("");
    onChange(r.list);
  };

  return (
    <div className="grid gap-3">
      <ul className="flex flex-wrap gap-2" aria-label={`${kind === "plate" ? "Plates" : "Bars"} (${unit})`}>
        {list.map((v, i) => (
          <li key={v} className="inline-flex h-11 items-center gap-1 rounded-full border border-border-strong/40 bg-card pr-1 pl-3.5 text-sm font-medium tabular-nums">
            <span>
              {formatNumber(v)} {unit}
            </span>
            {kind === "bar" && i === 0 && <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted-foreground">Default</span>}
            {kind === "bar" && i > 0 && (
              <Button variant="ghost" size="sm" className="h-9 px-2 text-xs" onClick={() => onChange([v, ...list.filter((_, j) => j !== i)])} aria-label={`Make the ${formatNumber(v)} ${unit} bar the default`}>
                Make default
              </Button>
            )}
            <Button variant="ghost" size="icon-sm" className="rounded-full" disabled={list.length <= min} onClick={() => onChange(list.filter((_, j) => j !== i))} aria-label={`Remove ${formatNumber(v)} ${unit} ${noun}`}>
              <X className="size-4" aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <div className="grid gap-1.5">
        <label htmlFor={inputId} className={rowLabel}>
          Add a {noun} ({unit})
        </label>
        <div className="flex gap-2">
          <Input
            id={inputId}
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            disabled={list.length >= max}
            placeholder={kind === "plate" ? "e.g. 2.5" : "e.g. 15"}
          />
          <Button variant="tonal" size="lg" onClick={add} disabled={list.length >= max} aria-label={`Add ${noun} (${unit})`}>
            <Plus aria-hidden /> Add
          </Button>
        </div>
        {error && (
          <p id={errorId} className={fieldErrorText} role="alert">
            {error}
          </p>
        )}
        <p className={caption}>
          {list.length >= max ? `That's the most ${noun}s (${max}).` : `Up to ${max} ${noun}s.`}
          {kind === "bar" ? " The default bar is used first by the plate calculator and the empty-bar warm-up." : ""}
        </p>
      </div>
    </div>
  );
}

let nextKey = 1;
const withKeys = (steps: readonly { percent: number; reps: number }[]): Step[] => steps.map((s) => ({ ...s, key: nextKey++ }));

/** More → Workout settings: rest timer, workout screen options, plates and bars, warm-up steps. */
export function WorkoutSettingsForm({ initial, unit }: { initial: WorkoutSettings; unit: WeightUnit }) {
  const [s, setS] = useState<WorkoutSettings>(initial);
  const [steps, setSteps] = useState<Step[]>(() => withKeys(initial.warmupSteps));
  const [plateUnit, setPlateUnit] = useState<WeightUnit>(unit);
  const [message, setMessage] = useState<Message>(null);
  const [pending, start] = useTransition();
  const set = <K extends keyof WorkoutSettings>(k: K, v: WorkoutSettings[K]) => setS((p) => ({ ...p, [k]: v }));

  const save = () => {
    const input = { ...s, warmupSteps: steps.map(({ percent, reps }) => ({ percent, reps })) };
    const checked = workoutSettingsInputSchema.safeParse(input);
    if (!checked.success) return setMessage({ ok: false, text: checked.error.issues[0]?.message ?? "Please check your settings." });
    start(async () => {
      setMessage(null);
      const r = await saveWorkoutSettings(checked.data);
      setMessage(r.ok ? { ok: true, text: "Saved. Your next workout uses these settings." } : { ok: false, text: r.error });
    });
  };

  const updateStep = (i: number, patch: Partial<Step>) => setSteps((l) => l.map((st, j) => (j === i ? { ...st, ...patch } : st)));
  const addStep = () =>
    setSteps((l) => {
      if (l.length >= WARMUP_STEP_LIMITS.max) return l;
      const top = Math.max(0, ...l.map((x) => x.percent));
      return [...l, { key: nextKey++, percent: Math.min(WARMUP_STEP_LIMITS.percentMax, top + 10), reps: 2 }];
    });

  return (
    <form
      className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <Section id="ws-rest" title="Rest timer" hint="Used when an exercise has no rest time of its own.">
        <RestSelect id="ws-default-rest" label="Default rest" value={s.defaultRestSeconds} onChange={(v) => set("defaultRestSeconds", v ?? 0)} />
        <RestSelect
          id="ws-warmup-rest"
          label="Rest after a warm-up set"
          value={s.warmupRestSeconds}
          onChange={(v) => set("warmupRestSeconds", v)}
          sameAsDefault
        />
        <div className="grid divide-y divide-border/70">
          <SwitchRow label="Rest after a drop set" hint="Off: go straight into the next drop." checked={s.restAfterDropSet} onChange={(v) => set("restAfterDropSet", v)} />
          <SwitchRow label="Sound when rest ends" checked={s.sound} onChange={(v) => set("sound", v)} />
          <SwitchRow label="Vibrate when rest ends" hint="Where your phone supports it." checked={s.vibration} onChange={(v) => set("vibration", v)} />
        </div>
      </Section>

      <Section id="ws-workout" title="During a workout">
        <div className="grid divide-y divide-border/70">
          <SwitchRow label="Show RPE column" hint="How hard each set felt, 1–10." checked={s.showRpe} onChange={(v) => set("showRpe", v)} />
          <SwitchRow label="Keep screen on" hint="While a workout is open, where the browser allows it." checked={s.keepScreenOn} onChange={(v) => set("keepScreenOn", v)} />
          <SwitchRow
            label="Jump to the next exercise in a superset"
            hint="After you log a set, move to the next exercise in the group."
            checked={s.supersetAutoScroll}
            onChange={(v) => set("supersetAutoScroll", v)}
          />
        </div>
        <div className="grid gap-1.5">
          <p id="ws-previous-label" className={rowLabel}>
            &ldquo;Previous&rdquo; values come from
          </p>
          <Segmented
            labelledBy="ws-previous-label"
            value={s.previousFrom}
            onChange={(v) => set("previousFrom", v)}
            options={[
              { value: "any", label: "Any workout" },
              { value: "routine", label: "Same routine" },
            ]}
          />
        </div>
        <div className="grid gap-1.5">
          <p id="ws-week-label" className={rowLabel}>
            First day of the week
          </p>
          <Segmented
            labelledBy="ws-week-label"
            value={s.firstDayOfWeek}
            onChange={(v) => set("firstDayOfWeek", v)}
            options={[
              { value: "mon", label: "Monday" },
              { value: "sun", label: "Sunday" },
            ]}
          />
        </div>
      </Section>

      <Section id="ws-plates" title="My plates and bars" hint="The plate calculator and warm-ups only use what you have. Each unit keeps its own list.">
        <Segmented
          label="Plate unit"
          value={plateUnit}
          onChange={setPlateUnit}
          options={[
            { value: "kg", label: "Kilograms" },
            { value: "lb", label: "Pounds" },
          ]}
        />
        <h3 className={rowLabel}>My plates</h3>
        <WeightList key={`plates-${plateUnit}`} kind="plate" unit={plateUnit} list={s.plates[plateUnit]} onChange={(l) => set("plates", { ...s.plates, [plateUnit]: l })} />
        <h3 className={rowLabel}>My bars</h3>
        <WeightList key={`bars-${plateUnit}`} kind="bar" unit={plateUnit} list={s.bars[plateUnit]} onChange={(l) => set("bars", { ...s.bars, [plateUnit]: l })} />
        <Button
          variant="outline"
          className="w-full"
          onClick={() => {
            set("plates", { ...s.plates, [plateUnit]: [...PLATE_SETS[plateUnit].plates] });
            set("bars", { ...s.bars, [plateUnit]: [...PLATE_SETS[plateUnit].bars] });
          }}
        >
          <RotateCcw aria-hidden /> Reset {plateUnit} plates and bars
        </Button>
      </Section>

      <Section
        id="ws-warmup"
        title="Warm-up steps"
        hint="Each step is a share of your working weight. Warm-ups are always done lightest first, and steps that round to the same weight are skipped."
      >
        <ol className="grid gap-3" aria-label="Warm-up steps">
          {steps.map((st, i) => (
            <li key={st.key} className="grid gap-2 rounded-xl bg-surface-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">Step {i + 1}</span>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" disabled={i === 0} onClick={() => setSteps((l) => moveItem(l, i, -1))} aria-label={`Move step ${i + 1} up`}>
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button variant="ghost" size="icon" disabled={i === steps.length - 1} onClick={() => setSteps((l) => moveItem(l, i, 1))} aria-label={`Move step ${i + 1} down`}>
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    disabled={steps.length <= WARMUP_STEP_LIMITS.min}
                    onClick={() => setSteps((l) => l.filter((_, j) => j !== i))}
                    aria-label={`Remove step ${i + 1}`}
                  >
                    <X aria-hidden />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="grid min-w-0 gap-1">
                  <label htmlFor={`ws-step-${st.key}-percent`} className={caption}>
                    Weight
                  </label>
                  <NativeSelect id={`ws-step-${st.key}-percent`} value={st.percent} onChange={(e) => updateStep(i, { percent: Number(e.target.value) })} aria-label={`Step ${i + 1} weight`}>
                    {warmupPercentChoices(st.percent).map((p) => (
                      <option key={p} value={p}>
                        {warmupPercentLabel(p)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="grid min-w-0 gap-1">
                  <label htmlFor={`ws-step-${st.key}-reps`} className={caption}>
                    Reps
                  </label>
                  <NativeSelect id={`ws-step-${st.key}-reps`} value={st.reps} onChange={(e) => updateStep(i, { reps: Number(e.target.value) })} aria-label={`Step ${i + 1} reps`}>
                    {WARMUP_REP_CHOICES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="tonal" onClick={addStep} disabled={steps.length >= WARMUP_STEP_LIMITS.max}>
            <Plus aria-hidden /> Add step
          </Button>
          <Button variant="outline" onClick={() => setSteps(withKeys(DEFAULT_WORKOUT_SETTINGS.warmupSteps))}>
            <RotateCcw aria-hidden /> Reset steps
          </Button>
        </div>
        <p className={caption}>
          {steps.length >= WARMUP_STEP_LIMITS.max ? "That's the most steps (6)." : "1 to 6 steps."} This is not medical advice.
        </p>
      </Section>

      <div className="grid gap-3">
        {message && (
          <StatusMessage tone={message.ok ? "success" : "error"} role={message.ok ? "status" : "alert"}>
            {message.text}
          </StatusMessage>
        )}
        <StickyActionBar>
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Saving…" : "Save workout settings"}
          </Button>
        </StickyActionBar>
      </div>
    </form>
  );
}
