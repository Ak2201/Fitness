"use client";

import { useEffect, useId, useState, useTransition, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Ban, Bell, Plus, RotateCcw, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ListGroup, ListRow } from "@/components/ui/list";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { NativeSelect } from "@/components/ui/select";
import { StatusMessage } from "@/components/ui/status";
import { StickyActionBar } from "@/components/layout/StickyActionBar";
import { installHint } from "@/lib/pwa/install";
import { pushDeviceState, type PushDeviceState } from "@/lib/rest-alerts/device";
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
import { EquipmentFields, RebuildOffer } from "./EquipmentSection";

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

// ---- Phase 16: rest alert on the lock screen ---------------------------------------------------------------------

/** This device's notification state, read in the browser (null while checking or before hydration). */
function usePushDeviceState(): PushDeviceState | null {
  const [state, setState] = useState<PushDeviceState | null>(null);
  useEffect(() => {
    let alive = true;
    const check = async () => {
      const nav = navigator as Navigator & { standalone?: boolean };
      const standalone = window.matchMedia?.("(display-mode: standalone)").matches || nav.standalone === true;
      const hint = installHint({ userAgent: nav.userAgent, standalone, touchPoints: nav.maxTouchPoints ?? 0, canPrompt: false });
      const hasPushApis = "serviceWorker" in nav && "PushManager" in window && "Notification" in window;
      let subscribed = false;
      if (hasPushApis) {
        try {
          const reg = await nav.serviceWorker.getRegistration();
          subscribed = Boolean(await reg?.pushManager.getSubscription());
        } catch {
          subscribed = false;
        }
      }
      const permission = hasPushApis ? Notification.permission : "default";
      if (alive) setState(pushDeviceState({ hasPushApis, permission, subscribed, hint }));
    };
    void check();
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

const DEVICE_TEXT: Record<PushDeviceState, string> = {
  on: "Notifications are on for this device.",
  off: "Notifications aren't on for this device yet.",
  denied: "Notifications are blocked for this site. Allow them in your phone's settings, then come back.",
  install: "On iPhone, this works in the app added to your Home Screen: tap Share, then Add to Home Screen, and open it from there.",
  unsupported: "This browser can't show notifications.",
};

/** Under the switch: whether this device can get the alert, the way to turn notifications on, and honest timing. */
function RestAlertDevice() {
  const state = usePushDeviceState();
  return (
    <div className="grid gap-2 rounded-xl bg-surface-2 p-3" data-testid="rest-alert-device">
      {state && <p className="text-sm">{DEVICE_TEXT[state]}</p>}
      {state === "off" && (
        <>
          <p className={caption}>Save these settings first, then turn notifications on in Reminders.</p>
          <Link href="/more/reminders" className={cn(buttonVariants({ variant: "tonal" }), "w-full")}>
            <Bell aria-hidden /> Turn on notifications
          </Link>
        </>
      )}
      <p className={caption}>
        The alert arrives within about 10–20 seconds of rest ending, and only says rest is over. On iPhone it works only in the app added to your Home Screen.
        With the app open, you get its sound instead.
      </p>
    </div>
  );
}
// ---- end Phase 16 ------------------------------------------------------------------------------------------------

let nextKey = 1;
const withKeys = (steps: readonly { percent: number; reps: number }[]): Step[] => steps.map((s) => ({ ...s, key: nextKey++ }));

/** More → Workout settings: rest timer, workout screen options, plates and bars, warm-up steps. */
export function WorkoutSettingsForm({ initial, unit }: { initial: WorkoutSettings; unit: WeightUnit }) {
  const [s, setS] = useState<WorkoutSettings>(initial);
  const [steps, setSteps] = useState<Step[]>(() => withKeys(initial.warmupSteps));
  const [plateUnit, setPlateUnit] = useState<WeightUnit>(unit);
  const [message, setMessage] = useState<Message>(null);
  const [offerRebuild, setOfferRebuild] = useState(false);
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
      // Phase 19: equipment changed and there's a plan → ask "Rebuild my plan?".
      setOfferRebuild(r.ok && r.offerRebuild === true);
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
      {/* Phase 19: My equipment */}
      <Section id="ws-equipment" title="Where you train" hint="Your plan, quick workouts and exercise swaps use what you have.">
        <EquipmentFields value={s.equipment} onChange={(v) => set("equipment", v)} />
      </Section>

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
          {/* Phase 16: rest-over push */}
          <SwitchRow
            label="Rest alert on lock screen"
            hint="A notification when rest is over, if your phone is locked or the app is in the background. Needs notifications allowed on this device."
            checked={s.restAlertPush}
            onChange={(v) => set("restAlertPush", v)}
          />
        </div>
        {s.restAlertPush && <RestAlertDevice />}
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
        {/* Phase 16: number entry and exercises to avoid */}
        <div className="grid gap-1.5">
          <p id="ws-keypad-label" className={rowLabel}>
            Number entry
          </p>
          <Segmented
            labelledBy="ws-keypad-label"
            value={s.keypad}
            onChange={(v) => set("keypad", v)}
            options={[
              { value: "system", label: "Phone keyboard" },
              { value: "app", label: "FitPlan keypad" },
            ]}
          />
          <p className={caption}>The FitPlan keypad has steps for your plates, so weights stay loadable.</p>
        </div>
        <ListGroup aria-label="More workout settings">
          <ListRow
            href="/more/workout-settings/avoid"
            icon={<Ban />}
            title="Exercises to avoid"
            subtitle={s.avoidExercises.length ? `${s.avoidExercises.length} left out of suggestions and swaps` : "Left out of suggestions and swaps"}
          />
        </ListGroup>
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
                  <label htmlFor={`ws-step-${i + 1}-percent`} className={caption}>
                    Weight
                  </label>
                  <NativeSelect id={`ws-step-${i + 1}-percent`} value={st.percent} onChange={(e) => updateStep(i, { percent: Number(e.target.value) })} aria-label={`Step ${i + 1} weight`}>
                    {warmupPercentChoices(st.percent).map((p) => (
                      <option key={p} value={p}>
                        {warmupPercentLabel(p)}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="grid min-w-0 gap-1">
                  <label htmlFor={`ws-step-${i + 1}-reps`} className={caption}>
                    Reps
                  </label>
                  <NativeSelect id={`ws-step-${i + 1}-reps`} value={st.reps} onChange={(e) => updateStep(i, { reps: Number(e.target.value) })} aria-label={`Step ${i + 1} reps`}>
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

      {message && (
        <StatusMessage tone={message.ok ? "success" : "error"} role={message.ok ? "status" : "alert"}>
          {message.text}
        </StatusMessage>
      )}
      {offerRebuild && <RebuildOffer onDismiss={() => setOfferRebuild(false)} />}
      <StickyActionBar>
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving…" : "Save workout settings"}
        </Button>
      </StickyActionBar>
    </form>
  );
}
