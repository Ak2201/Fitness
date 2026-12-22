# Hevy gap analysis (workouts)

Written 2026-12-22 against branch `phase-14-redesign` (commit `8713f5c`). Analysis only: no code was changed.

Goal from the owner: every Hevy workout feature inside FitPlan, with mainly the same layouts and flows, improved, in
our own design and wording.

## How to read this

- **Status**: `has` = works today; `partial` = the core exists but a named piece is missing; `missing` = nothing yet.
- **Size**: S = under a day, M = 1–3 days, L = a week or more (or a new subsystem).
- **Free / Pro** describes Hevy's tiers, only for context. FitPlan has no paid tier.
- "Unverified" = public sources disagreed or we could not confirm it. Hevy's own website and help centre refuse
  automated reads (HTTP 403), so Hevy facts come from the App Store listing and version history (read directly),
  search-result summaries of Hevy's help and feature pages, and reviews. See Sources.
- Timing: the Ember redesign (`docs/design/redesign-spec.md` §8.4) forbids behaviour changes while it is in progress.
  Everything below is built after Phase 14 lands, using its components (§4, §6.3).

Hevy tiers in short: free = unlimited logging, full exercise library, rest timer, social feed, 4 routines, 7 custom
exercises, about 3 months of graph history. Pro = unlimited routines and custom exercises, full history and
longer-range statistics, extra measurements, Hevy Trainer, the public API. Prices seen: $2.99–3.99 a month,
$23.99 a year, $74.99 lifetime (varies by region and source).

## 1. Gap table

### A. Logging a workout

| # | Hevy feature | Status | Evidence | What to build (our design and wording) | Size | DB? | Privacy / safety |
|---|---|---|---|---|---|---|---|
| A1 | Start an empty workout; start from a routine; resume | has | `startEmptyWorkout`, `startRoutine` (`src/app/(app)/workout/actions.ts`, `routines/actions.ts`); `ActiveWorkoutBar` | Nothing | – | No | – |
| A2 | Set table: set, previous, weight, reps, tick; tap previous to copy; add set copies last; untick | has | `src/components/workout/ExerciseCard.tsx` (`copyPrevious`, `previousFor`) | Nothing | – | No | – |
| A3 | Set types: normal, warm-up, drop, failure | has | `workout_sets.set_type` (`20261207000000_workout_pro.sql`); type sheet in `ExerciseCard.tsx` | Nothing | – | No | – |
| A4 | RPE per set, off until switched on | partial | `rpePref.ts` (per device, localStorage); `rpe` 5–10 in half steps | Move the switch into a Workout settings screen (A17) so it follows the account; add a short "what RPE means" help sheet in our words | S | Yes (with A17) | – |
| A5 | Supersets: pick any exercises into a group | partial | `setSuperset` only joins "with next exercise"; picker multi-select + superset only in the live workout (phase 9 known gap) | "Add to superset" sheet listing all exercises with tick boxes; same in routine editor and edit-workout; coloured side bar per group (already there) | M | No (`superset_group` exists) | – |
| A6 | Auto-scroll to the next exercise in a superset (unverified) | missing | not in `WorkoutLogger.tsx` | After a tick inside a superset, scroll to the next member's next open set; setting to turn off; respect reduced motion | S | No | – |
| A7 | Automatic rest timer per exercise, −15/+15, skip, sound and vibration, survives leaving the screen | has | `RestTimer.tsx`, `restStore.ts`, `beep.ts`, `setRestTime` (remember → `exercise_prefs.rest_seconds`) | Nothing for the core | – | No | Timer store holds end time only |
| A8 | Rest skipped before a drop set | missing | no drop-set rule in `ExerciseCard.tsx` / `restNext.ts` | Pure rule in `src/lib/workouts`: no rest starts when the next open set is a drop set | S | No | – |
| A9 | Separate rest time for warm-up sets (unverified) | missing | one `rest_seconds` per exercise | Optional "Warm-up rest" in the rest sheet | S | Yes (`workout_exercises`, `routine_exercises`, `exercise_prefs`) | – |
| A10 | Default rest time, timer sound on/off and volume | missing | default is the DB's 90 s; `beep.ts` always plays | Part of Workout settings (A17): default rest, sound on/off, vibration on/off | S | Yes (with A17) | – |
| A11 | Rest-over alert when the phone is locked or another app is open | missing | beep only while the page is visible (`RestTimer.tsx`) | Web push at rest end through the existing reminders pipeline (`src/lib/reminders`), opt-in; text is fixed ("Rest is over"), no numbers | M | Maybe (per-user switch) | Push text must never contain health data. iOS needs the home-screen app |
| A12 | Stopwatch for timed sets (planks, holds) | missing | duration is typed in; no timer in `ExerciseCard.tsx` | Start/stop button in the duration cell that fills the time; keeps running if the screen is left (same store as rest) | S | No | – |
| A13 | Plate calculator (custom plate list unverified) | partial | `PlatesSheet.tsx`, `src/lib/workouts/plates.ts` (fixed plate list, 3 bar choices, kg and lb) | "My plates and bars": choose which plates you own and a custom bar weight; calculator uses them | S | Yes (profile jsonb or small table) | – |
| A14 | Warm-up set calculator | partial | `warmup.ts`, `addWarmupSets` (server recomputes; only before any set is logged) | Let the user edit the warm-up steps (percent × reps) and reuse them; allow adding after sets exist | S | Yes (profile jsonb) | – |
| A15 | Notes on an exercise in a workout; workout title and notes | has | `updateExerciseNote`; finish sheet in `WorkoutLogger.tsx` | Nothing | – | No | – |
| A16 | Pinned exercise note that shows every time (and routine-level notes) | partial | `exercise_prefs.note` exists and is read (`queries.ts`), but nothing writes it; `routines.notes` exists | "Pin this note" switch in the note sheet → writes `exercise_prefs.note`; show it above the per-workout note | S | No | Free text: keep out of logs |
| A17 | Workout settings screen (about 12 switches: sound, default rest, first weekday, previous values, warm-up sets, keep awake, RPE, superset scrolling, inline timer, live record alert, plate calculator) | missing | More has Units, Appearance, Reminders only (`src/app/(app)/more/page.tsx`) | More → Workout settings: default rest, sound, vibration, RPE column, keep screen on, superset auto-scroll, live record banner, first day of week, "previous" source (A18) | M | Yes (`profiles.workout_settings` jsonb or columns, zod-checked) | – |
| A18 | "Previous" from the same routine or from any workout (unverified) | missing | previous = last time the exercise was done (`queries.ts`) | Setting: last time anywhere (default) or last time in this routine | S | Yes (with A17) | – |
| A19 | Keep screen awake | has | wake lock in `WorkoutLogger.tsx` (where the browser supports it) | Add the off switch in A17 | S | – | – |
| A20 | Live record banner while logging | has | `markRecords` in `ExerciseCard.tsx`, `records.ts` | Nothing | – | No | – |
| A21 | Replace, remove, reorder (drag) exercises mid-workout | has | `replaceExercise`, `removeExercise`, `ReorderSheet`/`DragList` | Nothing | – | No | – |
| A22 | Minimise the workout and browse the app | has | `ActiveWorkoutBar.tsx` | Nothing | – | No | – |
| A23 | Finish flow: unticked-sets prompt, title, notes, duration; discard | has | finish sheet in `WorkoutLogger.tsx`; `discardWorkout` | Nothing | – | No | – |
| A24 | Photo or video on a finished workout (up to 3) | missing | no media on `workout_logs` | Up to 3 photos per workout in a private bucket, reusing the body-photo pipeline (re-encode in the browser, signed URLs). No video in the first version (size, Vercel limits) | M | Yes (table + storage policies + isolation test + export) | Strip metadata; private bucket under `<user id>/` |
| A25 | Warning on a set logged with zero reps/time/distance | partial | `checkSetValues` (`src/lib/validation/workout.ts`) rejects an empty or zero time/distance, but accepts 0 reps without a prompt | Ask "Log this set with 0 reps?" before saving | S | No | Flag, never clamp |
| A26 | Custom number keypad with plate/next shortcuts | missing | native keyboard | Optional: a small bar above the keyboard with "next field" and ± step buttons. Low value on the web | M | No | – |
| A27 | Lock-screen / Live Activity widget (tick sets while locked) | missing | not possible from a web app | Not buildable as a PWA. Nearest: A11 push at rest end, the Apple Watch app, and the existing "Log next set" Shortcut | – | – | – |
| A28 | Tag the gym on a workout | missing | – | Optional free-text "Where" on a workout with remembered places. Only useful with gym leaderboards (E8); otherwise skip | S | Yes | Location-like data: private, never shared by default |

### B. Routines

| # | Hevy feature | Status | Evidence | What to build | Size | DB? | Privacy / safety |
|---|---|---|---|---|---|---|---|
| B1 | Create, edit, duplicate, reorder, delete routines | has | `RoutineEditor.tsx`, `RoutineMenu.tsx`, `save_routine()` | Nothing (no routine cap, unlike Hevy free) | – | No | – |
| B2 | Folders: create, rename, reorder, delete, move routines | has | `RoutineLibrary.tsx`, `createFolder`/`renameFolder`/`moveFolder`/`deleteFolder` | Nothing | – | No | – |
| B3 | Save a finished workout as a routine; update routine after changes | has | `saveWorkoutAsRoutine`, `updateRoutineFromWorkout`, `AfterWorkout.tsx` | Nothing | – | No | – |
| B4 | Repeat a past workout | has | `repeatWorkout` | Nothing | – | No | – |
| B5 | Routine library ("Explore"): about 26 ready-made programs, filters for level, goal, equipment; saved as a folder | missing | `src/lib/training/templates.ts` is only input for the plan generator; "My plan" sessions can be copied (`copyPlanSession`) | Our own set of programs written by us (JSON under `src/data/`, built only from our 90 exercises), an Explore page with level/goal/equipment chips, "Add to my routines" creates a folder | M | No (static data; copies become normal routines) | Write our own programs and descriptions; show "This is not medical advice." |
| B6 | Share a routine or folder by link (structure only, no weights); viewable without an account | missing | – | "Share routine" → opt-in public link with a random token showing exercises, sets and rep ranges only; "Add to my routines" for signed-in users; revoke any time | M | Yes (`routine_shares` + token-scoped SECURITY DEFINER read) | Off by default; never includes weights, notes or history; rate-limit the public read |
| B7 | Multi-select in the exercise picker inside the routine editor | partial | multi-select only in the live workout (phase 9 known gap) | Reuse `ExercisePicker` multi-select in `RoutineEditor` and `WorkoutEditor` | S | No | – |
| B8 | Rep ranges, per-set types and rest in a routine | has | `routine_exercises.sets` jsonb; `routines.ts` | Nothing | – | No | – |

### C. Exercise library

| # | Hevy feature | Status | Evidence | What to build | Size | DB? | Privacy / safety |
|---|---|---|---|---|---|---|---|
| C1 | Large library (hundreds of exercises) | partial | 90 exercises in `src/data/exercises.json` | Grow to roughly 250–300 with our own instructions; new seed migration per the `SEED_MIGRATION` rule | L | Yes (seed migration only) | Write our own text |
| C2 | Filter by muscle and by equipment; search | partial | picker has both (`ExercisePicker.tsx`); the Exercises page has muscle only (`ExerciseBrowser.tsx`) | Add the equipment chip row to `ExerciseBrowser` | S | No | – |
| C3 | Custom exercises (create) | partial | `createCustomExercise` from the picker only; no edit or delete action; no entry on the Exercises page | "New exercise" on the Exercises page; edit name/muscles/equipment; delete (blocked or archived when used in history); secondary muscles | M | Maybe (archive flag) | Deleting must not rewrite history |
| C4 | Image on a custom exercise (unverified) | missing | – | Optional photo, same private-bucket pipeline as progress photos | S | Yes | Private bucket |
| C5 | Demonstration videos / animations and step-by-step instructions | partial | text steps only (`instructions`, "How-to" tab in `ExerciseTabs.tsx`) | Our own simple illustrations or licensed media, added gradually; start with a muscle highlight on the body diagram we already drew (`RecoveryMap.tsx`) | L | Maybe (media path column) | Never reuse Hevy's animations or videos. Licensed media needs a licence |
| C6 | Exercise page: charts (heaviest weight, est. 1RM, best set volume, session volume, reps…) | has | `ExerciseChart.tsx`, `exerciseStats.ts` | Nothing | – | No | – |
| C7 | Exercise history and records, rep records | has | `ExerciseTabs.tsx`, `exerciseDetail.ts` | Nothing | – | No | – |
| C8 | Tracking types (weight × reps, bodyweight, weighted/assisted, duration, distance…) | has | `src/lib/workouts/tracking.ts` | Nothing | – | No | – |
| C9 | Recent exercises first in the picker | has | `ExercisePicker.tsx` "Recent" | Nothing | – | No | – |

### D. Statistics and progress

| # | Hevy feature | Status | Evidence | What to build | Size | DB? | Privacy / safety |
|---|---|---|---|---|---|---|---|
| D1 | Totals and weekly charts (workouts, time, volume, sets) | has | `/workout/stats`, `stats.ts`, `WeeklyTotalsChart.tsx` | Nothing | – | No | – |
| D2 | Ranges up to a year and all time (Pro) | partial | 7/30/90 days only (`stats/page.tsx`) | Add 1 year and All time; `statsQueries.ts` already pages past 1,000 rows | S | No | – |
| D3 | Sets per muscle group per week (Pro) | has | `weeklyMuscleSets`, `WeeklyMuscleChart.tsx` | Nothing. Note: we leave warm-ups out; Hevy counts them. Keep ours | – | No | – |
| D4 | Muscle distribution chart and body diagram | partial | bar list (`MuscleSplit.tsx`); body diagram exists for recovery (`RecoveryMap.tsx`) | Reuse our body diagram on the stats page, shaded by share of sets, with the table view kept | S | No | Never colour alone |
| D5 | Most-trained exercises ("main exercises", Pro) | partial | `topExercises` shown in the monthly report only | Add a "Most trained" card to `/workout/stats` for the chosen range | S | No | – |
| D6 | Monthly report | has | `/workout/stats/report`, `monthlyReport` | Nothing | – | No | – |
| D7 | Year in review | missing | – | Yearly page from the same functions: totals, records, top exercises, busiest month, streak | M | No | – |
| D8 | Calendar: month, year and multi-year views | partial | month calendar (`WorkoutCalendar.tsx`, `/workout/history`) | Year view (12 small months) | S | No | – |
| D9 | Weekly streak | has | `weekStreak` (`calendar.ts`) | Nothing | – | No | – |
| D10 | Body weight and measurements | has | `src/lib/progress/measurements.ts` (waist, chest, hips, arm, thigh, neck); weigh-ins | Optional extra sites (shoulders, calves, forearm, left/right) and a body-fat entry | S | Yes (check constraint / enum values) | – |
| D11 | Progress photos | has | `progress-photos` bucket, `src/app/(app)/progress/body/Photos.tsx` | Nothing | – | No | Already private |
| D12 | Yearly best badge ("best this year") | missing | records are all-time (`records.ts`) | Add a "best this year" kind to `markRecords` | S | No | – |
| D13 | Strength level compared with other users | missing | – | Only with social (tier 3). Offline alternative: compare with your own past selves | L | Yes | Needs many users' data: opt-in only |

### E. Social

| # | Hevy feature | Status | Evidence | What to build | Size | DB? | Privacy / safety |
|---|---|---|---|---|---|---|---|
| E1 | Public profile (name, photo, bio, workout count) | missing | Profile is private details only (`more/profile`) | Opt-in public profile with a handle; separate table from `profiles` so health fields can never leak | L | Yes | Private by default; RLS; separate table |
| E2 | Follow / followers, private account with requests | missing | – | Follow with approval required by default | L | Yes | RLS on both sides; block and remove |
| E3 | Home feed of followed people's workouts | missing | – | Feed page reading only workouts their owner chose to share | L | Yes | Per-workout visibility, default private |
| E4 | Likes and comments (and replies) | missing | – | Likes, comments, delete own, report | L | Yes | Moderation and reporting are needed once more than one person uses it |
| E5 | Discover feed, suggested people, contacts matching | missing | – | Not planned; search by handle only | – | – | Contact upload is a privacy risk: do not build |
| E6 | Per-workout visibility and privacy settings | missing | – | Comes with E3 | – | Yes | Default private |
| E7 | Share a workout as an image (several designs; light, dark, transparent) or to other apps | missing | only photos use `toBlob` | Summary screen → "Share": draw a card on a canvas in the browser (title, date, duration, volume, records, exercise list) in Ember colours, then Web Share or download. Nothing leaves the device until the user shares | M | No | Built in the browser; user chooses what is shown (hide weights option) |
| E8 | Gym profiles and leaderboards | missing | – | Not planned | – | – | – |
| E9 | Public link to one workout | missing | – | Optional, same token pattern as B6 | S | Yes | Opt-in, revocable |

### F. Coaching and AI

| # | Hevy feature | Status | Evidence | What to build | Size | DB? | Privacy / safety |
|---|---|---|---|---|---|---|---|
| F1 | Hevy Trainer (Pro): program from experience, goal, equipment; rule-based, not AI | has | plan generator (`src/lib/training/generator.ts`, `buildProgram.ts`), onboarding | Nothing for the core | – | No | "This is not medical advice." already shown |
| F2 | Progressive-overload targets and in-workout tips | has | `overload.ts`, `start.ts`, coaching line in `ExerciseCard.tsx` | Nothing | – | No | – |
| F3 | Trainer options: change split, exercise variety, work around an injury, plateau tip → replace exercise | partial | split and days via schedule/plan versions; `exercise_prefs`; no injury flags or variety setting | "Avoid these movements" list used by `selectExercises.ts`; plateau hint offering a swap after repeated misses | M | Yes (profile column or table) | Injury notes are health data: RLS, never in logs; wording must not sound like treatment advice |
| F4 | Send a workout to an AI chat / AI connectors | partial | in-app Coach (`/coach`, `src/lib/ai/*`) reads recent workouts | Optional "Ask coach about this workout" button on the summary, through the existing quota and `<user_data>` block | S | No | Existing AI rules apply (no numbers from the model) |
| F5 | Hevy Coach (separate paid product for personal trainers and clients) | missing | – | Out of scope for a personal app | – | – | – |

### G. Devices, integrations, data

| # | Hevy feature | Status | Evidence | What to build | Size | DB? | Privacy / safety |
|---|---|---|---|---|---|---|---|
| G1 | Apple Watch app: log sets, rest timer, finish without the phone, heart rate | has | `watch/` (`FitPlanWatch`, `FitPlanCore`; `WorkoutSessionManager.swift`), docs/watch.md | Nothing for parity. Hevy also has complications and yearly records on the watch: optional | – | No | – |
| G2 | Wear OS app | missing | – | Not planned (owner uses Apple Watch). Would be a separate native app | L | No | – |
| G3 | Apple Health: every finished workout is written to Health | partial | only watch-started workouts reach Health (`watch/FitPlanWatch/WorkoutSessionManager.swift`); the Shortcut sync only reads Health (`/api/shortcuts/health`); a workout logged in the web app is not written | A web app cannot write to Health itself. Extend the FitPlan Shortcut with a "Save last workout to Health" step fed by a small token-scoped endpoint (type, start, duration) | M | No | Health sync must skip these (FitPlan source) to avoid double counting |
| G4 | Health Connect / Google Fit (Android) | missing | – | Not possible from a web app; skip | – | – | – |
| G5 | Strava: finished workouts post automatically (one way) | missing | no Strava code | "Connect Strava" in More; on finish, post title, time and a text summary of sets | M | Yes (encrypted tokens table) | Needs a Strava API application (client id + secret, OAuth). Opt-in; sends workout data to a third party; tokens sealed like `token_blob` |
| G6 | Export data (CSV) | has | `/api/export`, `EXPORT_TABLES` | Nothing (ours also includes routines; Hevy's CSV does not) | – | No | – |
| G7 | Import workouts from other apps (CSV from Strong, Hevy and others) | missing | export only | Importer that runs in the browser like the Apple Health import: parse CSV, map exercise names to ours (create custom ones where unknown), preview, send in batches ≤ 500, server recomputes | M | Maybe (import batch id for undo) | Never upload the raw file; zod on every row |
| G8 | Public API with personal key (Pro); webhooks unverified | partial | personal tokens `fp_…` for Shortcuts (`/api/shortcuts/*`), write-only for weight/food/health | Read endpoints for workouts and routines on the same token scheme, only if the owner wants scripts | M | No | Token-scoped functions, rate limit as today |
| G9 | Web version | has | FitPlan is the web app | Nothing | – | – | – |
| G10 | Offline logging with later sync | has | `public/sw.js`, `Outbox.tsx`, `src/lib/offline` | Nothing | – | No | – |
| G11 | Home-screen widgets, watch complications | missing | – | Not possible for a PWA; complications are optional watch work | – | – | – |

### H. Settings

| # | Hevy feature | Status | Evidence | What to build | Size | DB? | Privacy / safety |
|---|---|---|---|---|---|---|---|
| H1 | Units: kg/lb, km/mi, plus cm/in for measurements | partial | `profiles.weight_unit`, `distance_unit` (`more/units`); measurements in cm | Add cm/in for body measurements | S | Yes (one column) | – |
| H2 | Light / dark theme | has | `src/lib/theme.ts`, More → Appearance | Nothing | – | No | – |
| H3 | First day of the week | missing | weeks start on a fixed day (`stats.ts` `weekStart`) | Setting in A17, used by stats, streak and calendar | S | Yes (with A17) | – |
| H4 | Languages | missing | English only | Not planned | L | No | – |
| H5 | Reminders / notifications | has | `src/lib/reminders`, More → Reminders | Nothing | – | No | – |
| H6 | Account: export, delete account | has | More → Your data, `delete_my_account()` | Nothing | – | No | – |

## 2. Counts

Derived from the table above (89 rows):

- **has: 34**
- **partial: 20**
- **missing: 35**. Of these, 9 are not planned or not possible for a web app (A27, D13, E5, E8, F5, G2, G4, G11, H4),
  7 belong to social (E1–E4, E6, E9 and the gym tag A28), and 19 are buildable gaps.

## 3. Build list

### Tier 1: must-have for logging parity

Small, all inside the logger and its settings; one migration covers them.

1. **Workout settings screen** (A17) with default rest, sound, vibration, RPE column, keep screen on, first day of
   week, "previous" source (A4, A10, A18, A19, H3). One `profiles` change.
2. **Supersets with any exercises** + auto-scroll to the next one (A5, A6).
3. **Rest rules**: no rest before a drop set; optional warm-up rest (A8, A9).
4. **Stopwatch for timed sets** (A12).
5. **Pinned exercise notes** (A16): the column exists, add the switch.
6. **My plates and bars**; editable warm-up steps (A13, A14).
7. **Picker multi-select everywhere** (B7) and equipment filter on the Exercises page (C2).
8. **Custom exercises: create from the Exercises page, edit, delete** (C3).
9. **Zero-value warning check** (A25).

### Tier 2: strong extras

10. **Share a workout as an image** (E7): the most visible Hevy feature we lack; no server work.
11. **Routine library / Explore** with our own programs (B5).
12. **Statistics top-ups**: 1 year and all-time ranges, body diagram on the muscle split, "Most trained", year view
    calendar, "best this year" badge, year in review (D2, D4, D5, D8, D12, D7).
13. **Bigger exercise library** (C1), then simple visuals of our own (C5).
14. **Import from other apps' CSV** (G7).
15. **Rest-over push when the phone is locked** (A11); **save phone-logged workouts to Apple Health** through the
    Shortcut (G3).
16. **Share a routine by link** (B6).
17. **Photos on a workout** (A24); extra measurement sites and cm/in (D10, H1).

### Tier 3: later or optional

18. **Strava** (G5): needs a Strava API application.
19. **Trainer extras**: movements to avoid, plateau swap hint (F3); "Ask coach about this workout" (F4).
20. **Read API** on personal tokens (G8).
21. **Social**: profile, follow, feed, likes, comments, per-workout visibility (E1–E4, E6, E9). Large, and only
    worth it once other people use the app.
22. Custom-exercise image (C4), custom keypad bar (A26), gym tag (A28).
23. Not planned / not possible on the web: Live Activity (A27), widgets (G11), Wear OS (G2), Health Connect (G4),
    discover and contacts (E5), gym leaderboards (E8), strength level vs others (D13), coach platform (F5),
    languages (H4).

## 4. Items that need a database change

| Item | Change |
|---|---|
| A17 (+A4, A10, A18, A19, H3) | `profiles.workout_settings` jsonb (or columns), zod-validated |
| A9 | warm-up rest seconds on `workout_exercises`, `routine_exercises`, `exercise_prefs` |
| A13, A14 | plate/bar inventory and warm-up steps on the profile (can live in the A17 jsonb) |
| A11 | per-user "rest alert" switch (can live in reminder settings) |
| A24 | `workout_photos` table + storage policies + isolation test + `EXPORT_TABLES` |
| A28 | place text on `workout_logs` (optional) |
| B6, E9 | `routine_shares` / `workout_shares` with token hash + token-scoped read function |
| C1 | new exercise seed migration (data only) |
| C3 | archive flag for custom exercises (if delete is blocked by history) |
| C4, C5 | media path column / bucket |
| D10, H1 | more measurement sites; `profiles.length_unit` |
| F3 | movements-to-avoid list |
| G5 | Strava tokens table (sealed) |
| G7 | optional import batch id on `workout_logs` for undo |
| E1–E4, E6, D13 | new social tables (profiles, follows, visibility, likes, comments, reports) |

No DB change: G3, A5, A6, A8, A12, A16, A25, A26, B5, B7, C2, D2, D4, D5, D7, D8, D12, E7, F4, G8.

Every new user table follows the project rules: RLS `to authenticated` keyed on `(select auth.uid())`, a cross-user
isolation test in `tests/integration`, an entry in `EXPORT_TABLES`, and cascade on account delete.

## 5. Boundaries

**Keep (proven layouts and flows, not protected by themselves):** the set table (SET / PREVIOUS / weight / REPS / ✓),
flat exercise sections with a "…" menu, the rest timer bar and its sheet, routine cards with a start button, folders,
the finish sheet, the minimised-workout bar, the Explore → folder flow, a share-card after finishing.

**Never copy:** Hevy's name, logo, wordmark, colours, fonts as a set, illustrations, icons, exercise animations and
videos, screenshots, program names and descriptions, help or interface text, share-card designs, or anything pulled
from their app, site or API. All text is written by us; all visuals follow the Ember spec. Do not describe FitPlan
as a Hevy clone in the interface or store text. Do not fetch data from Hevy's servers; importing a user's own
exported CSV file is fine.

**Social, if ever built:** opt-in, private by default, per-workout visibility, follow by approval, separate public
profile table so no health field (weight, calories, photos, measurements) can be exposed, RLS on every table with
isolation tests, block/report/delete tools, no contact upload, no public discovery without consent, under-18 safety
flags respected.

**Safety:** programs and suggestions show "This is not medical advice."; injury/avoid lists are worded as preferences,
not treatment; unsafe values are flagged, never clamped; no health data in push text, logs or analytics.

**Third-party accounts, keys or assets needed:**
- Strava (G5): a Strava API application: client id, client secret, OAuth redirect, and their API terms.
- Exercise media (C5): assets we draw ourselves, or a paid/open licence for a media set.
- Rest-over push (A11): no new account; uses the existing web-push (VAPID) keys.
- Wear OS / Android health (G2, G4): Google Play developer account and a native app; not planned.
- Everything else uses what the project already has (Supabase, Vercel, Anthropic key for the coach).

## 6. Sources

Hevy facts (read 2026-12-22):
- Read directly: App Store listing and version history (description, Pro prices, versions 3.1.8 to 3.6.1):
  https://apps.apple.com/us/app/hevy-workout-tracker-gym-log/id1458862350
- Hevy's own pages, seen only as search-result summaries (the pages refuse automated reads):
  - Feature guide: https://help.hevyapp.com/hc/en-us/articles/33106320824727
  - Set types: https://help.hevyapp.com/hc/en-us/articles/34896293707927-Set-Types-in-Hevy-Explained-Drop-Sets-Warm-Up-Sets-and-More
  - Sets per muscle group: https://help.hevyapp.com/hc/en-us/articles/44128140257431-How-Does-Sets-per-Muscle-Group-Work
  - Live Activity: https://help.hevyapp.com/hc/en-us/articles/35649846517399
  - Strava: https://help.hevyapp.com/hc/en-us/articles/38279744541591-Using-Hevy-with-Strava-Setup-Syncing-and-Editing-Workouts
  - Sharing workouts and routines: https://help.hevyapp.com/hc/en-us/articles/34953501503895-How-to-Share-Workouts-and-Routines-in-Hevy
  - Social guide: https://help.hevyapp.com/hc/en-us/articles/35688036014231-Hevy-App-Social-Guide-Connect-Follow-and-Share-Your-Workouts
  - Integrations: https://help.hevyapp.com/hc/en-us/categories/33072994406423-Integrations
  - Feature pages: https://www.hevyapp.com/features/workout-settings/ , /features/workout-set-types/ ,
    /features/gym-workout-routines/ , /features/share-folders-routines/ , /features/training-chart/ ,
    /features/gym-progress/ , /features/social-features/ , /features/discovery-feed/ , /features/strava-integration/ ,
    /features/live-activity/
  - Community updates: https://www.hevyapp.com/community-updates/july-26/ and /october-26/
  - Pricing comparison: https://www.hevyapp.com/hevy-pricing-comparison/
- Reviews used for tier limits and cross-checks: https://repreturn.com/hevy-app-review/ ,
  https://aitoolsbakery.com/blog/hevy-review/ , https://gymgod.app/blog/hevy-review , https://griptapp.com/compare/hevy-review ,
  https://griptapp.com/help/export-workouts-from-hevy , https://fruitpunch.ai/review/hevy

Unverified or conflicting, treated cautiously above:
- Whether the warm-up calculator is Pro-only.
- Whether the social feed can be fully hidden.
- Custom-exercise images (C4), the exact list of workout settings (A17), superset auto-scroll (A6), warm-up rest (A9),
  "previous" source (A18), custom plate list (A13) and webhooks (G8) come from general knowledge of the app and a page
  title ("12 workout settings"), not a page we could read. Confirm in the app before building to match.
- The Play Store listing could not be read; Wear OS and Health Connect are confirmed by search summaries only.
- Prices differ between sources.

FitPlan facts were checked in the code at the paths given in each row.
