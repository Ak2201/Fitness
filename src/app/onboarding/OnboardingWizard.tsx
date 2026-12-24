"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, ArrowRight, CircleAlert, CircleCheck, Pencil } from "lucide-react";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { Controller, useController, useForm, useWatch, type Control, type FieldPath } from "react-hook-form";
import type { z } from "zod";
import { CheckboxChips } from "@/components/forms/CheckboxChips";
import { ChoiceCards } from "@/components/forms/ChoiceCards";
import { DayPicker } from "@/components/forms/DayPicker";
import { FieldError } from "@/components/forms/FieldError";
import { NumberField } from "@/components/forms/NumberField";
import { StickyActionBar } from "@/components/layout/StickyActionBar";
import { bodyWeightDelta, bodyWeightInputToKg, displayBodyWeight, formatBodyWeight, formatNumber, type WeightUnit } from "@/lib/units";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DISCLAIMER } from "@/lib/config";
import { ACTIVITY_LABELS, CARDIO_LABELS, EXPERIENCE_LABELS, FOCUS_LABELS, GOAL_LABELS } from "@/lib/labels";
import { AGGRESSIVE_RATE_FRACTION, buildPlan, SAFETY_FLAG_MESSAGES, targetWeightFromBodyFat } from "@/lib/nutrition";
import { toPlanInput } from "@/lib/plans/mapping";
import { DAY_SHORT } from "@/lib/training/schedule";
import { cn } from "@/lib/utils";
import {
  ACTIVITY_LEVELS,
  CARDIO_TYPES,
  EXPERIENCE_LEVELS,
  GOALS,
  goalIssues,
  makeOnboardingSchema,
  MAX_WEEKLY_RATE_KG,
  STEP_FIELDS,
  TRAINING_FOCUSES,
  type OnboardingSchema,
  type OnboardingValues,
} from "@/lib/validation/onboarding";
import { createPlan } from "./actions";

type FormInput = z.input<OnboardingSchema>;

const STEPS = [
  { key: "about", title: "About you", blurb: "Used to estimate how much energy your body burns." },
  { key: "body", title: "Your body now", blurb: "Your starting point. You can update it any time." },
  { key: "goal", title: "Your goal", blurb: "Where you want to get to, and how fast." },
  { key: "training", title: "Training", blurb: "How much time you have for the gym and cardio." },
  { key: "confirm", title: "Confirm", blurb: "Check your answers, then generate your plan." },
] as const;
type StepKey = (typeof STEPS)[number]["key"];

const toNumber = (v: unknown) =>
  v === "" || v === null || v === undefined ? undefined : typeof v === "number" ? v : Number(v);
const numberOpts = { setValueAs: toNumber };

const stepOfField = (field: string): number => {
  const idx = (Object.keys(STEP_FIELDS) as (keyof typeof STEP_FIELDS)[]).findIndex((k) =>
    (STEP_FIELDS[k] as readonly string[]).includes(field),
  );
  return idx === -1 ? 0 : idx;
};

/** `today` (YYYY-MM-DD, the user's local date) comes from the server so nothing reads the clock while rendering. */
export function OnboardingWizard({ initial, today, unit = "kg" }: { initial: Partial<FormInput>; today: string; unit?: WeightUnit }) {
  const schema = useMemo(() => makeOnboardingSchema(today), [today]);
  const [step, setStep] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, startSubmit] = useTransition();

  const form = useForm<FormInput, unknown, OnboardingValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      targetType: "weight",
      trainingDays: 4,
      gymDays: [1, 2, 4, 5],
      minutesPerSession: 60,
      cardioTypes: [],
      cardioDays: {},
      trainingFocus: "muscle",
      ...initial,
    },
  });
  const {
    register,
    control,
    formState: { errors },
  } = form;
  const values = useWatch({ control });

  const stepKey: StepKey = STEPS[step].key;

  const goTo = (n: number) => {
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  async function next() {
    if (stepKey === "confirm") return;
    const fields = STEP_FIELDS[stepKey] as readonly FieldPath<FormInput>[];
    const fieldsOk = await form.trigger([...fields]);

    let crossOk = true;
    if (stepKey === "goal" && fieldsOk) {
      const v = form.getValues();
      const issues = goalIssues({
        weightKg: Number(v.weightKg),
        bodyFatPct: v.bodyFatPct,
        goal: v.goal!,
        targetType: v.targetType!,
        targetWeightKg: v.targetWeightKg,
        targetBodyFatPct: v.targetBodyFatPct,
        timelineWeeks: v.timelineWeeks,
      });
      for (const issue of issues) form.setError(issue.path, { type: "custom", message: issue.message });
      crossOk = issues.length === 0;
    }
    if (fieldsOk && crossOk) goTo(step + 1);
  }

  // Ignore a submit that arrives right as the confirm step appears (a double-tap on "Next", or a
  // stray click landing on the new button), so the user always gets to review before saving.
  const confirmShownAt = useRef(0);
  useEffect(() => {
    if (stepKey === "confirm") confirmShownAt.current = Date.now();
  }, [stepKey]);
  const settled = () => stepKey === "confirm" && Date.now() - confirmShownAt.current > 500;

  const handleValid = form.handleSubmit(
    (data) => {
      setServerError(null);
      startSubmit(async () => {
        const result = await createPlan(data, today);
        // createPlan redirects on success; we only get here on failure.
        if (result?.error) {
          setServerError(result.error);
          const fieldErrors = result.fieldErrors ?? {};
          for (const [field, message] of Object.entries(fieldErrors)) {
            form.setError(field as FieldPath<FormInput>, { type: "server", message });
          }
          const first = Object.keys(fieldErrors)[0];
          if (first) goTo(stepOfField(first));
        }
      });
    },
    (errs) => {
      const first = Object.keys(errs)[0];
      if (first) goTo(stepOfField(first));
    },
  );
  const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (!settled()) {
      e.preventDefault();
      return;
    }
    return handleValid(e);
  };

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-3.5rem)] w-full max-w-lg flex-col px-4 pt-5 pb-4 md:pt-8">
      {/* Progress header */}
      <div className="mb-6 grid gap-1">
        <p className="type-overline text-muted-foreground">
          Step {step + 1} of {STEPS.length}
        </p>
        <div
          className="mt-1 flex h-1 w-full gap-1"
          role="progressbar"
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-valuenow={step + 1}
          aria-label="Onboarding progress"
        >
          {STEPS.map((s, i) => (
            <span
              key={s.key}
              className={cn("h-full flex-1 rounded-full transition-colors duration-(--dur-base)", i < step ? "bg-brand" : i === step ? "bg-brand/50" : "bg-surface-3")}
            />
          ))}
        </div>
        <h1 className="type-title mt-4">{STEPS[step].title}</h1>
        <p className="text-sm text-muted-foreground">{STEPS[step].blurb}</p>
      </div>

      <form onSubmit={onSubmit} noValidate className="flex flex-1 flex-col gap-6">
        <div key={stepKey} className="animate-fade-up grid grid-cols-[minmax(0,1fr)] gap-6">
        {stepKey === "about" && (
          <>
            <div className="grid gap-1.5">
              <Label htmlFor="displayName">
                What should we call you? <span className="font-normal text-muted-foreground">(optional)</span>
              </Label>
              <Input id="displayName" autoComplete="given-name" {...register("displayName")} />
              <FieldError id="displayName-error" message={errors.displayName?.message} />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="dateOfBirth">Date of birth</Label>
              <Input
                id="dateOfBirth"
                type="date"
                max={today}
                autoComplete="bday"
                aria-invalid={Boolean(errors.dateOfBirth)}
                aria-describedby={errors.dateOfBirth ? "dateOfBirth-error" : undefined}
                {...register("dateOfBirth")}
              />
              <FieldError id="dateOfBirth-error" message={errors.dateOfBirth?.message} />
            </div>

            <Controller
              control={control}
              name="sex"
              render={({ field }) => (
                <ChoiceCards
                  name="sex"
                  legend="Sex (used in the BMR formula)"
                  columns={2}
                  options={[
                    { value: "male", label: "Male" },
                    { value: "female", label: "Female" },
                  ]}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.sex?.message}
                />
              )}
            />

            <NumberField id="heightCm" label="Height" unit="cm" error={errors.heightCm?.message} {...register("heightCm", numberOpts)} />

            <Controller
              control={control}
              name="activityLevel"
              render={({ field }) => (
                <ChoiceCards
                  name="activityLevel"
                  legend="Daily activity outside the gym"
                  options={ACTIVITY_LEVELS.map((a) => ({ value: a, ...ACTIVITY_LABELS[a] }))}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.activityLevel?.message}
                />
              )}
            />
          </>
        )}

        {stepKey === "body" && (
          <>
            {unit === "lb" ? (
              <BodyWeightField control={form.control} name="weightKg" label="Current weight" unit={unit} error={errors.weightKg?.message} />
            ) : (
              <NumberField id="weightKg" label="Current weight" unit="kg" error={errors.weightKg?.message} {...register("weightKg", numberOpts)} />
            )}
            <NumberField
              id="bodyFatPct"
              label="Body fat (optional)"
              unit="%"
              hint="Skip if you don't know. Needed only for a body-fat goal."
              error={errors.bodyFatPct?.message}
              {...register("bodyFatPct", numberOpts)}
            />
          </>
        )}

        {stepKey === "goal" && (
          <>
            <Controller
              control={control}
              name="goal"
              render={({ field }) => (
                <ChoiceCards
                  name="goal"
                  legend="Main goal"
                  options={GOALS.map((g) => ({ value: g, ...GOAL_LABELS[g] }))}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.goal?.message}
                />
              )}
            />

            {values.goal && values.goal !== "maintain" && (
              <>
                <Controller
                  control={control}
                  name="targetType"
                  render={({ field }) => (
                    <ChoiceCards
                      name="targetType"
                      legend="Set the target by"
                      columns={2}
                      options={[
                        { value: "weight", label: "Weight" },
                        { value: "bodyFat", label: "Body fat %" },
                      ]}
                      value={field.value}
                      onChange={field.onChange}
                    />
                  )}
                />

                {values.targetType === "bodyFat" ? (
                  <div className="grid grid-cols-2 gap-3">
                    <NumberField id="bodyFatPct-goal" label="Current body fat" unit="%" error={errors.bodyFatPct?.message} className="grid gap-1.5" {...register("bodyFatPct", numberOpts)} />
                    <NumberField id="targetBodyFatPct" label="Target body fat" unit="%" error={errors.targetBodyFatPct?.message} className="grid gap-1.5" {...register("targetBodyFatPct", numberOpts)} />
                  </div>
                ) : unit === "lb" ? (
                  <BodyWeightField control={form.control} name="targetWeightKg" label="Target weight" unit={unit} error={errors.targetWeightKg?.message} />
                ) : (
                  <NumberField id="targetWeightKg" label="Target weight" unit="kg" error={errors.targetWeightKg?.message} {...register("targetWeightKg", numberOpts)} />
                )}

                <NumberField
                  id="timelineWeeks"
                  label="Timeline"
                  unit="weeks"
                  inputMode="numeric"
                  step={1}
                  error={errors.timelineWeeks?.message}
                  {...register("timelineWeeks", numberOpts)}
                />

                <RatePreview values={values} unit={unit} />
              </>
            )}
          </>
        )}

        {stepKey === "training" && (
          <>
            <Controller
              control={control}
              name="gymDays"
              render={({ field }) => (
                <DayPicker
                  id="gymDays"
                  legend="Which days can you go to the gym?"
                  hint={`${field.value?.length ?? 0} ${(field.value?.length ?? 0) === 1 ? "day" : "days"} a week. Miss one and your sessions move to the next day you picked.`}
                  value={(field.value ?? []).filter((d): d is number => typeof d === "number")}
                  onChange={(days) => {
                    field.onChange(days);
                    form.setValue("trainingDays", Math.max(1, days.length), { shouldValidate: false });
                  }}
                  error={errors.gymDays?.message ?? errors.trainingDays?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="minutesPerSession"
              render={({ field }) => (
                <ChoiceCards
                  name="minutesPerSession"
                  legend="Minutes per session"
                  columns={4}
                  compact
                  options={[30, 45, 60, 75, 90, 120].map((m) => ({ value: m, label: `${m}` }))}
                  value={field.value}
                  onChange={field.onChange}
                  error={errors.minutesPerSession?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="experienceLevel"
              render={({ field }) => (
                <ChoiceCards
                  name="experienceLevel"
                  legend="Lifting experience"
                  options={EXPERIENCE_LEVELS.map((e) => ({ value: e, ...EXPERIENCE_LABELS[e] }))}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.experienceLevel?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="trainingFocus"
              render={({ field }) => (
                <ChoiceCards
                  name="trainingFocus"
                  legend="What matters most in the gym?"
                  options={TRAINING_FOCUSES.map((f) => ({ value: f, ...FOCUS_LABELS[f] }))}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  error={errors.trainingFocus?.message}
                />
              )}
            />
            <Controller
              control={control}
              name="cardioTypes"
              render={({ field }) => (
                <CheckboxChips
                  legend="Cardio you enjoy"
                  hint="Pick any. We'll build your cardio plan around these."
                  options={CARDIO_TYPES.map((c) => ({ value: c, label: CARDIO_LABELS[c] }))}
                  value={field.value ?? []}
                  onChange={field.onChange}
                />
              )}
            />
            {(values.cardioTypes ?? []).length > 0 && (
              <Controller
                control={control}
                name="cardioDays"
                render={({ field }) => (
                  <div className="grid gap-3 rounded-xl bg-surface-2 p-3">
                    <p className="text-sm text-muted-foreground">
                      Pick the days you can do each one, or leave a row empty and we&apos;ll choose.
                    </p>
                    {(values.cardioTypes ?? []).map((c) =>
                      c ? (
                        <DayPicker
                          key={c}
                          size="sm"
                          legend={`${CARDIO_LABELS[c]} days`}
                          value={((field.value ?? {})[c] ?? []).filter((d): d is number => typeof d === "number")}
                          onChange={(days) => {
                            const nextDays = { ...(field.value ?? {}) } as Record<string, number[]>;
                            if (days.length) nextDays[c] = days;
                            else delete nextDays[c];
                            field.onChange(nextDays);
                          }}
                        />
                      ) : null,
                    )}
                  </div>
                )}
              />
            )}
          </>
        )}

        {stepKey === "confirm" && <ConfirmStep values={values} today={today} onEdit={goTo} unit={unit} />}
        </div>

        {serverError && (
          <Alert variant="destructive" role="alert">
            <CircleAlert aria-hidden />
            <AlertDescription className="text-foreground">{serverError}</AlertDescription>
          </Alert>
        )}

        {/* Sticky action bar (thumb-reachable on phones); on a short step it rests at the foot of the screen. */}
        <StickyActionBar className="mt-auto">
          {step > 0 && (
            <Button type="button" variant="outline" size="lg" onClick={() => goTo(step - 1)} disabled={submitting}>
              <ArrowLeft aria-hidden /> Back
            </Button>
          )}
          {stepKey === "confirm" ? (
            <Button key="submit" type="submit" size="lg" disabled={submitting}>
              {submitting ? "Generating…" : "Generate my plan"}
            </Button>
          ) : (
            <Button key="next" type="button" size="lg" onClick={next}>
              Next <ArrowRight aria-hidden />
            </Button>
          )}
        </StickyActionBar>
      </form>
    </div>
  );
}

type Watched = Partial<FormInput>;

function formatDays(days: readonly (number | undefined)[] | undefined): string {
  const list = (days ?? []).filter((d): d is number => typeof d === "number").sort((a, b) => a - b);
  return list.length ? list.map((d) => DAY_SHORT[d - 1]).join(", ") : "—";
}

function impliedTarget(v: Watched): number | undefined {
  const w = toNumber(v.weightKg);
  if (w === undefined || Number.isNaN(w)) return undefined;
  if (v.targetType === "bodyFat") {
    const bf = toNumber(v.bodyFatPct);
    const tbf = toNumber(v.targetBodyFatPct);
    if (bf === undefined || tbf === undefined || tbf >= 99 || bf >= 99) return undefined;
    return targetWeightFromBodyFat(w, bf, tbf);
  }
  return toNumber(v.targetWeightKg);
}

/** Live "≈ 0.5 kg/week" preview with a sustainability hint. */
function RatePreview({ values, unit }: { values: Watched; unit: WeightUnit }) {
  const w = toNumber(values.weightKg);
  const target = impliedTarget(values);
  const weeks = toNumber(values.timelineWeeks);
  if (!w || !target || !weeks || weeks <= 0 || Number.isNaN(target)) return null;

  const rate = Math.abs(w - target) / weeks;
  const tooFast = rate > MAX_WEEKLY_RATE_KG;
  const aggressive = rate > w * AGGRESSIVE_RATE_FRACTION;

  const note = tooFast
    ? `More than ${MAX_WEEKLY_RATE_KG} kg (${bodyWeightDelta(MAX_WEEKLY_RATE_KG, "lb", 1)} lb) a week isn't realistic. Choose a longer timeline.`
    : aggressive
      ? "Fast: more than 1% of body weight per week is hard to sustain."
      : "Sustainable pace.";

  return (
    <Card variant="inset" className="gap-3" aria-live="polite">
      <p className="type-stat">
        ≈ {bodyWeightDelta(rate, unit)} {unit} per week
        {values.targetType === "bodyFat" && <span className="type-unit"> · target ≈ {formatBodyWeight(target, unit)}</span>}
      </p>
      {/* Pace warnings are shown right here, in full; the live region above announces them, so no extra role. */}
      {tooFast || aggressive ? (
        <Alert variant={tooFast ? "destructive" : "warning"} role={undefined}>
          <CircleAlert aria-hidden />
          <AlertDescription className="text-foreground">{note}</AlertDescription>
        </Alert>
      ) : (
        <p className="flex items-center gap-1.5 text-sm font-medium text-success-text">
          <CircleCheck className="size-4 shrink-0" aria-hidden />
          <span>{note}</span>
        </p>
      )}
    </Card>
  );
}

function ConfirmStep({ values, today, onEdit, unit }: { values: Watched; today: string; onEdit: (step: number) => void; unit: WeightUnit }) {
  const preview = useMemo(() => {
    try {
      return buildPlan(toPlanInput(values as OnboardingValues), today);
    } catch {
      return null;
    }
  }, [values, today]);

  const goal = values.goal ? GOAL_LABELS[values.goal].label : "—";
  const target =
    values.goal === "maintain"
      ? "Maintain current weight"
      : values.targetType === "bodyFat"
        ? `${values.targetBodyFatPct}% body fat in ${values.timelineWeeks} weeks`
        : `${values.targetWeightKg === undefined ? "—" : formatBodyWeight(Number(values.targetWeightKg), unit)} in ${values.timelineWeeks} weeks`;

  const sections = [
    {
      step: 0,
      title: "About you",
      rows: [
        ["Born", values.dateOfBirth],
        ["Sex", values.sex === "male" ? "Male" : values.sex === "female" ? "Female" : "—"],
        ["Height", `${values.heightCm} cm`],
        ["Activity", values.activityLevel ? ACTIVITY_LABELS[values.activityLevel].label : "—"],
      ],
    },
    {
      step: 1,
      title: "Body",
      rows: [
        ["Weight", values.weightKg === undefined ? "—" : formatBodyWeight(Number(values.weightKg), unit)],
        ["Body fat", values.bodyFatPct !== undefined ? `${values.bodyFatPct}%` : "—"],
      ],
    },
    { step: 2, title: "Goal", rows: [["Goal", goal], ["Target", target]] },
    {
      step: 3,
      title: "Training",
      rows: [
        ["Gym days", `${formatDays(values.gymDays)} · ${values.minutesPerSession} min`],
        ["Experience", values.experienceLevel ? EXPERIENCE_LABELS[values.experienceLevel].label : "—"],
        ["Focus", FOCUS_LABELS[values.trainingFocus ?? "muscle"].label],
        [
          "Cardio",
          values.cardioTypes?.length
            ? values.cardioTypes
                .map((c) => {
                  if (!c) return "";
                  const days = (values.cardioDays as Record<string, number[]> | undefined)?.[c];
                  return days?.length ? `${CARDIO_LABELS[c]} (${formatDays(days)})` : CARDIO_LABELS[c];
                })
                .join(", ")
            : "None",
        ],
      ],
    },
  ] as const;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {preview && (
        <Card variant="hero" className="gap-1">
          <p className="text-[13px] leading-[18px] text-muted-foreground">Your daily target will be about</p>
          <p className="type-hero">{preview.calorieTarget.toLocaleString()} kcal</p>
          <p className="mt-1 text-sm text-muted-foreground tabular-nums">
            Protein {preview.proteinG} g · Fat {preview.fatG} g · Carbs {preview.carbG} g
          </p>
        </Card>
      )}
      {preview?.flags.map((f) => (
        <Alert key={f} variant={f === "BELOW_SAFE_MINIMUM" || f === "UNDER_18" ? "destructive" : "warning"}>
          <CircleAlert aria-hidden />
          <AlertTitle>{SAFETY_FLAG_MESSAGES[f].title}</AlertTitle>
          <AlertDescription>{SAFETY_FLAG_MESSAGES[f].body}</AlertDescription>
        </Alert>
      ))}

      {sections.map((s) => (
        <section key={s.title} className="overflow-hidden rounded-2xl border border-border/70 bg-card shadow-card">
          <div className="flex min-h-12 items-center justify-between gap-3 border-b border-border/70 py-1 pr-2 pl-4">
            <h2 className="text-[15px] leading-5 font-semibold">{s.title}</h2>
            <Button type="button" variant="ghost" size="sm" className="text-brand-text" onClick={() => onEdit(s.step)}>
              <Pencil aria-hidden /> Edit
            </Button>
          </div>
          <dl className="divide-y divide-border/70">
            {s.rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-3 text-sm">
                <dt className="shrink-0 text-muted-foreground">{k}</dt>
                <dd className="min-w-0 text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
      <p className="text-center text-[13px] leading-[18px] text-muted-foreground">{DISCLAIMER}</p>
    </div>
  );
}

/**
 * Body weight typed in lb: the form keeps kg (so validation and the plan maths stay in kg); the box
 * shows and takes lb. Used only when the user's unit is lb.
 */
function BodyWeightField({
  control,
  name,
  label,
  unit,
  error,
}: {
  control: Control<FormInput, unknown, OnboardingValues>;
  name: "weightKg" | "targetWeightKg";
  label: string;
  unit: WeightUnit;
  error?: string;
}) {
  const {
    field: { value, onChange, onBlur },
  } = useController({ control, name });
  const [text, setText] = useState(() => {
    const kg = toNumber(value);
    return kg === undefined || Number.isNaN(kg) ? "" : formatNumber(displayBodyWeight(kg, unit));
  });
  return (
    <NumberField
      id={name}
      name={name}
      label={label}
      unit={unit}
      error={error}
      value={text}
      onBlur={onBlur}
      onChange={(e) => {
        setText(e.target.value);
        const n = toNumber(e.target.value);
        onChange(n === undefined || Number.isNaN(n) ? n : bodyWeightInputToKg(n, unit));
      }}
    />
  );
}
