# Phase 19 plan: quick workouts, my equipment, body estimates, training focus

Ideas taken from reading a fitness app's public website (features, workout generator, calculators). We build them in our
own design and wording; nothing of that app's name, text or look is copied.

Branch: `phase-19-quick-workouts`. One migration: `20261226000000_training_focus.sql`.

## 1. My equipment (do first — the other parts use it)

**What you see.** More → Workout settings gets a "Where you train" section: Big gym / Small gym / Home gym / Bodyweight only,
plus a checklist of equipment (barbell, dumbbell, machine, cable, kettlebell, Smith machine, trap bar, and new: pull-up bar,
bench, bands). Choosing a place ticks sensible defaults; you can untick anything.

**Where it's used.**
- Plan building (`buildProgram` → `selectSessionExercises`): candidates without your equipment are left out. If a slot has
  no option at all, it falls back to a bodyweight move for the same pattern, else keeps the original and marks it
  "needs equipment you don't have" (never silently drops a slot).
- Quick workouts (part 2) and the "Replace exercise" picker (a "Only what I have" filter, on by default).
- Changing equipment offers "Rebuild my plan" (new plan version, like changing schedule). It does not rewrite routines.

**Data.** No new column: `profiles.workout_settings.equipment` (`{ place, items[] }`, lenient parse, default = big gym with
everything, so existing users see no change). Pure logic in `src/lib/training/equipment.ts`:
`defaultsForPlace(place)`, `canDo(exercise, items)` (bodyweight always allowed; pull-up/dip moves need the bar; bench
presses need a bench), `filterLibrary(library, items)`. Requires a small mapping of exercise → extra needs (bench, bar)
derived from slug/pattern in code, tested against every library slug.

## 2. Quick workout

**What you see.** Workout tab → "Quick workout" next to "Start an empty workout". A sheet asks:
1. Focus: Full body, Upper, Lower, Push, Pull, or pick muscles (chest, back, shoulders, arms, legs, glutes, abs — chips).
2. Time: 20 / 30 / 45 / 60 / 90 min.
3. Where: defaults to your saved equipment (can switch to "Bodyweight only" for this one session).
4. Optional: add a cardio finisher (5–15 min, from your cardio types).

It shows a preview (exercises, sets × reps, ~minutes) with "Shuffle" (next variant) and per-exercise swap, then "Start".

**Rules.**
- Exercises chosen by the same pattern templates and level rules as the plan (`selectSessionExercises`), filtered by
  equipment and "Exercises to avoid", skipping muscles that the recovery map shows as not ready yet when there's another
  option (a note says so). Muscle-pick mode builds slots from the chosen muscles' patterns.
- Size from `exerciseCountForMinutes` / `prescribe`; targets come from progressive overload history exactly like routine
  starts (first time: no target). Decided on the server at start (`src/lib/workouts/start.ts` path), never from the client.
- It doesn't touch the plan queue: a quick workout is not "today's session", so the next plan session stays next. It counts
  in history, stats, streak, records and recovery like any workout. Workout title "Quick · Upper · 45 min" (editable).
- After finishing, the summary already offers "Save as routine".

**Data.** No schema change: a quick workout is a `workout_logs` row with no `session_id` and no `routine_id` (like an empty
workout), named "Quick · …", with targets in `workout_exercises.targets` as usual. Pure logic `src/lib/training/quick.ts` (`buildQuickWorkout(input, library,
history)`) with unit tests: every focus × time × place gives a valid session, no repeats, respects avoid/equipment,
deterministic per variant.

## 3. Body estimates (Progress → Body)

A card "Body estimates" under Measurements, computed in code from data you already log — nothing new to enter:
- **Body fat % (US Navy method)** from waist + neck (+ hips for women) and height. Shown only when the needed measurements
  exist (else "Add waist and neck to see this"). Range-labelled "estimate, often ±3–4 %".
- **BMI** with the healthy-range weight for your height, plus a line that BMI ignores muscle.
- **FFMI** (lean mass index) when a body-fat number exists (Navy estimate or one you entered on a weigh-in).
- Trend: the Navy estimate over time on the measurements chart (only dates with all inputs).

Safety: under-18 users see BMI note "adult ranges don't apply" and no FFMI; very low body-fat or BMI results are flagged
("below the usual healthy range"), never hidden or clamped. "This is not medical advice." on the card.
Logic `src/lib/progress/bodyEstimates.ts` (pure, unit-tested against published worked examples, cm/in both).
Not built: creatine dosing (supplement advice) and "ideal measurements" (unhealthy body standards).

## 4. Training focus

**What you see.** Onboarding / Update my plan, Training step: "What matters most in the gym?" — Muscle (default), Strength,
Fat loss & fitness, General health. The plan page shows the focus and what it changes.

**What it changes** (in `prescribe`, nothing else):
| Focus | Main lifts | Other compounds | Isolation | Rest |
|---|---|---|---|---|
| Muscle (today's behaviour) | 6–8 | 8–12 | 10–15 | as now |
| Strength | 3–5, +1 set | 6–8 | 8–12 | main 180 s |
| Fat loss & fitness | 8–10 | 10–12 | 12–15 | −30 s, supersets suggested for isolation pairs |
| General health | 8–12 | 10–12 | 12–15 | 60–90 s, 1 set fewer on isolation |
Beginners keep their gentler ranges whatever the focus (Strength for beginners = 5–8 on main lifts).
Progressive overload rules are unchanged (they work on any range).

**Data.** Migration adds `plans.training_focus text not null default 'muscle'` with a check constraint; existing plans
keep exactly today's numbers. RLS unchanged (column on an existing table). Validation in
`src/lib/validation/onboarding.ts`; server recomputes.

## Tests
- Unit: `equipment.test.ts` (every library slug classified; place defaults), `quick.test.ts`, `bodyEstimates.test.ts`,
  `selectExercises`/`buildProgram` tests for focus + equipment (empty/default settings give byte-identical programs).
- PGlite: migration applies; check constraint rejects unknown focus.
- Component: quick workout sheet (preview, shuffle, start disabled while pending), body estimates card states.
- e2e: start a quick workout at phone width; no sideways scroll on new screens.
- `npm test`, `npm run lint`, `npm run build`.

## Order of work
1. Equipment logic + settings UI + plan filtering. 2. Quick workout. 3. Body estimates. 4. Training focus + migration.
Each step: tests first, `npm test` + `npm run lint`, commit.

## Open questions (defaults in bold — I'll go with these unless you say otherwise)
1. Should quick workouts skip muscles that aren't recovered yet? **Yes, when another option exists, with a note.**
2. When you change equipment, rebuild your plan automatically or ask? **Ask ("Rebuild my plan?").** Your Fast-Track routines
   are never changed either way.
3. Default training focus for your account when this ships? **Stays "Muscle" (today's numbers)**; you can switch to
   Fat loss & fitness in Update my plan if you want the higher-rep version.
