# Phase 9: Hevy-style workouts (approved 2026-12-02)

Goal: the workout part works the way Hevy does: same features and flows, our own design and wording.

User choices: build all four gap areas, add a kg/lb setting (values stay stored in kg), and run it as one workflow with no pause between stages.

## Stages (each commits on `phase-9-hevy`)
1. **Units and exercise types**
   - Profile setting for kg or lb and km or mi. Storage stays in kg and metres; values are converted only for display and input.
   - New `exercises.tracking_type`: weight_reps, bodyweight_reps, weighted_bodyweight, assisted_bodyweight, duration, distance_duration, weight_distance.
   - `workout_sets` gains duration_seconds and distance_m, with per-type checks. Inputs, the "previous" column, records, volume and the plate calculator all follow the type.
   - Seed data sets a type for each library exercise, and custom exercises let you pick one.
2. **Routines and folders**
   - Tables `routine_folders`, `routines` and `routine_exercises`, which hold sets, rest, supersets and notes.
   - Create, edit, duplicate, reorder and delete routines; move them between folders.
   - Start a workout from a routine. "Save as routine" from a finished workout. When a routine-based workout ends with changes, offer "Update routine".
   - The generated plan's sessions still work alongside routines.
3. **Edit past workouts**
   - Reopen a finished workout in edit mode: sets, exercises, order, title, notes, date, start time and duration.
   - Records and stats are recalculated.
   - Delete a workout.
4. **Stats and tools**
   - Muscle split and sets per muscle per week, a monthly report, and a weekly streak.
   - Warm-up set calculator.
   - Drag-to-reorder exercises (keyboard-accessible fallback kept).
   - Exercise page tabs for Summary, History and Records, with best set, best 1RM, heaviest weight, best volume, and rep records.
5. **Hevy parity review**: an independent pass over the whole workout flow against a Hevy behaviour checklist, fixing any gaps.
6. **Final verification**: unit tests, lint, build, the integration suite, Playwright e2e, the RLS isolation tests, and CLAUDE.md notes.

Rules that apply throughout:
- RLS and cross-user tests on every new table.
- zod on every action.
- Server recomputes numbers.
- No health data in logs.

## Done (2026-12-02)
All six stages are committed on `phase-9-hevy` (not pushed or merged).

- Stage 1 (`53ed6bf`): kg/lb and km/mi setting; exercise tracking types; per-type set inputs, previous, records and volume.
- Stage 2 (`26c8fd1`): routines and folders, start from a routine, Save as routine, Update routine.
- Stage 3 (`f5fcddb`): edit past workouts (sets, exercises, order, title, notes, date, times); delete a workout.
- Stage 4 (`790a5d4`): muscle split, weekly sets per muscle, monthly report, streak, warm-up calculator,
  drag-to-reorder, exercise tabs with records.
- Stage 5 (`ec15044`): parity fixes: workout mini bar on every screen, rest timer that survives leaving the screen,
  tap Previous to copy, untick a set, add set copies the last set, unticked-sets prompt and title on Finish,
  picker filters, Recent and multi-select/superset, history page with month calendar, 375 px layout.
- Stage 6: verification. Fixed the Finish sheet reappearing over the edit screen (Next keeps the live workout page
  mounted but hidden after the redirect). npm test, lint, build, the integration suite and Playwright e2e
  (twice in a row, against the production build) all pass. CLAUDE.md has notes for this phase.

Known gaps:
- Inside a superset, the rest timer's "Next:" hint names the next set of the same exercise.
- Picker multi-select is only in the live workout (routine editor and edit-workout add one exercise per tap).
- Check on a real iPhone: mini bar placement above the tab bar, rest countdown after leaving/returning, the
  end-of-rest beep and vibration.
