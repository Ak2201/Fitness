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
