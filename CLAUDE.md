@AGENTS.md

# Fitness app — project rules

Personal fitness web app: workout planning/logging, food & calorie tracking, activity/Apple Health data.
Single user first, but always multi-user safe (auth + RLS).

## Stack
- Next.js 16 (App Router, TypeScript, `src/`), Tailwind v4, shadcn/ui (base-ui primitives)
  - Next 16: `middleware` is now `src/proxy.ts`; `params`/`searchParams`/`cookies()` are async.
  - Check `node_modules/next/dist/docs/` before using an unfamiliar Next API.
- Supabase (Postgres + RLS + email auth): hosted free dev project (no Docker). Migrations via `npm run db:push`,
  auth settings via `supabase config push`, types via `npm run db:types`.
- zod for validation, react-hook-form for forms
- Vitest (`npm test`: unit, jsdom components, PGlite migrations/RLS; `npm run test:db`: hosted RLS check),
  Playwright smoke (`npm run test:e2e`, needs the hosted project in .env.local)
- Deploy: Vercel, source on GitHub. AI (Anthropic API) only behind server routes.

## Working method (every phase)
- Plan first (files, migration, tests, open questions) and wait for approval.
- At most 3 clarifying questions at a time; state sensible defaults and continue.
- Small steps; run `npm test` and `npm run lint` after each; commit on branch `phase-N-<name>`.
- A phase is done only when `npm test`, `npm run lint`, `npm run build` all pass.
- End of phase: list done / unresolved / what the user must check manually. Stop for approval.

## Code rules
- Business logic (nutrition math, plan building, progression, regression) lives in pure functions
  under `src/lib/**` with unit tests written first. UI and server actions call into them.
- Server actions recompute derived numbers; never trust numbers sent from the client.
- Validate every form and route input with zod (shared schemas in `src/lib/validation`).
- Store values-at-time-of-logging in log rows so later data changes never rewrite history.
- Safety: flag unsafe targets (below minimum calories, aggressive rate, under 18); never silently clamp.
  Show "This is not medical advice." wherever a plan or recommendation is displayed.

- Exercise library: edit `src/data/exercises.json`, then `npm run db:seed-exercises`. Once the seed migration has
  been deployed, write the regenerated SQL to a NEW migration file instead of editing the old one.

- Workouts (Phase 7): progressive overload is `src/lib/training/overload.ts` (reps +1 per set up to the top of
  the range, then weight up; RPE-10 shortfall repeats; 3 missed targets → −10%). Targets are decided on the server
  when a workout starts (`src/lib/workouts/start.ts`) and stored in `workout_exercises.targets`; `saveSet` copies the
  set's target from there. Sessions run as a queue over the chosen gym days (`src/lib/training/queue.ts`); the goal
  date is re-projected from food balance, weigh-ins and missed sessions (`src/lib/progress/goalDate.ts`).
  Gym/cardio days live in `training_schedule`; changing them creates a new plan version.
- Workouts work like Hevy (Phase 9) in our own design and wording; never copy its branding, names or visuals.
  - Units: `profiles.weight_unit` (kg/lb) and `distance_unit` (km/mi), set in More → Units. Storage is always kg and
    metres; convert only at display/input with `src/lib/units` (no hard-coded "kg" in workout UI). Body weight too:
    `formatBodyWeight`/`bodyWeightInputToKg` (lb to 1 dp, no plate grid); weigh-ins send `{ weight, unit }` and
    `makeWeighInSchema` converts on the server.
  - Tracking types: `exercises.tracking_type` (weight_reps, bodyweight_reps, weighted/assisted_bodyweight, duration,
    distance_duration, weight_distance) decides inputs, previous, targets, volume and records
    (`src/lib/workouts/tracking.ts`); `workout_sets` per-type checks live in `private.check_workout_set_values`.
  - Routines: `routine_folders` / `routines` / `routine_exercises`, saved atomically via `save_routine()`; pure
    conversions in `src/lib/workouts/routines.ts` (start a routine, Save as routine, the "Update routine" diff).
    Plan sessions still work alongside routines.
  - Editing past workouts: `WorkoutEditor` + `updateWorkoutDetails` (times from `editTimes.ts`, user time zone);
    a finished workout never reopens (trigger `keep_workout_finished`). Records are worked out from history
    (`records.ts`), never stored, so edits and deletes recalculate them.
  - Live workout: rest timer kept in localStorage (`restStore.ts`, end time only, no health data);
    `ActiveWorkoutBar` shows the open workout on every (app) screen. Sheets reset when Next hides a page.
  - Stats: `src/lib/workouts/stats.ts` (muscle split, sets per muscle per week, monthly report; warm-ups left out,
    secondary muscles count 0.5), streak in `calendar.ts`, warm-ups in `warmup.ts`, exercise records in
    `exerciseDetail.ts`.
- Units & tracking types (Phase 9): storage is always kg and metres; `profiles.weight_unit`/`distance_unit` only change
  display/input (`src/lib/units`: lb snaps to 0.25 lb, no round-trip drift; More → Units). The planner works on the unit's
  loadable grid (5 lb steps) and returns kg. `exercises.tracking_type` (`src/lib/workouts/tracking.ts`) decides logger
  columns, "previous", targets, records, volume and charts; `checkSetValues` + a DB trigger enforce per-type values
  (assisted: weight_kg = assistance, lower is better). Seed changes go to the file named by `SEED_MIGRATION`.

- Routines (Phase 9): tables routine_folders / routines / routine_exercises (sets jsonb: type + optional values or
  rep range, kg/m); saved atomically via `save_routine()` (security invoker). Pure logic in `src/lib/workouts/routines.ts`:
  start = routine values where given, else progressive overload from history (first time: no target); targets carry
  `setType` so warm-ups come pre-set. After a routine workout whose structure changed (exercises, order, set count/types,
  rest, supersets) the summary offers "Update routine"; sets with values take the logged values, empty sets stay automatic.
  Plan sessions show as "My plan" and can be copied into routines. Deleting a folder keeps its routines unless asked.
- Editing past workouts (Phase 9): /workout/history/[id]/edit (`WorkoutEditor`) reuses ExerciseCard/ExerciseActions with
  `editing` (only logged sets, no timers/rest/outbox: saves go direct; Save flushes changed rows, then
  `updateWorkoutDetails`). Times come from `src/lib/workouts/editTimes.ts` in the user's zone (`getUserTimeZone`): date ≤
  today, nothing in the future, 1 min–24 h. A trigger keeps finished workouts finished. Replacing an exercise in a finished
  workout moves its sets if the tracking type matches. Records/stats/queue/goal date are computed from rows; actions
  revalidate /workout, /dashboard, /progress, /activity.
- Workout stats (Phase 9): numbers in `src/lib/workouts/stats.ts` (muscle split: working sets, primary 1, secondary ½,
  cardio excluded; weekly series; `monthlyReport` judges records against all earlier history), fetched by
  `statsQueries.ts` (paged past 1,000 rows, filtered via `workout_logs!inner`). Pages /workout/stats and
  /workout/stats/report. Exercise page tabs use `exerciseDetail.ts` (records incl. best workout volume and rep records =
  heaviest weight for ≥ N reps, 1–12). Warm-ups: `warmup.ts` + `addWarmupSets` (server recomputes; only before any set of
  that exercise is logged; shifts stored targets so working sets keep theirs). Reorder: `ReorderSheet`/`DragList`
  (pointer drag + arrow buttons/keys) → `reorderExercises`. `Sheet` ignores closes made by its own effect cleanup
  (React dev re-runs effects), so a sheet mounted already open stays open. Client modules export no constants used by
  server code (put shared constants in src/lib).

- Look (Phase 10): light/dark per device via `src/lib/theme.ts` (inline head script, More → Appearance; never health
  data). Accent is our own orange: `bg-brand`/`text-brand-foreground` for primary actions, `text-brand-text` for accent
  text (contrast-safe), `bg-done` for logged set rows. Workout screens follow Hevy's layout (flat exercise sections,
  SET/PREVIOUS/KG/REPS/✓, RPE hidden unless switched on: `rpePref.ts`) with our colours, icons and wording. Prettier
  has no config here: if you format, use `--print-width 160` and only on files you changed.

- Charts: Recharts client components using the validated `--viz-series-*` tokens in globals.css; always a legend
  for 2+ series, a tooltip, and a "Show as table" view.

- Apple Health import runs entirely in the browser (Web Worker + fflate streaming unzip); only daily
  totals, workouts and weigh-ins are sent to the server in batches of at most 500. Never upload the raw file.
- Calorie balance: with Apple active energy, don't add imported workouts or gym sessions again.

- AI: model `claude-opus-5-5` (src/lib/ai/config.ts) with server-side refusal fallback; only server code imports
  src/lib/ai/client.ts. The model never supplies nutrition numbers or calorie decisions: it parses text, explains
  numbers decided in code, or coaches from a delimited <user_data> block. Every AI route: auth, zod, ai_quota_take,
  token usage recorded, logs without prompt/response text. Tests fake the Anthropic client (no real API calls).

- Offline/PWA (Phase 8): `public/sw.js` (hand-written; rules in `strategyFor`, tested in tests/pwa) caches build
  files cache-first and pages network-first; never API/auth/login/server actions. Sets save through
  `components/workout/Outbox.tsx` (queue in IndexedDB, `src/lib/offline`), relying on saveSet's upsert being
  idempotent. Logout (`LogoutButton`) clears caches + queue. Bump `VERSION` in sw.js when its rules change.
  Icons: edit `scripts/make-icons.mjs`, run `node scripts/make-icons.mjs`.
- Saved meals / copying (`src/lib/food/meals.ts`): items are built on the server from food_logs rows (per-unit
  snapshot + amount); logging them recomputes totals. Barcode camera: `CameraScanner` (native BarcodeDetector,
  else `barcode-detector` ponyfill with its .wasm copied to public/vendor by `scripts/copy-vendor.mjs`);
  only check-digit-valid codes are looked up (`src/lib/food/barcode.ts`).
- Reminders: pg_cron → `private.dispatch_reminders()` (due rules in `private.due_reminders`, tested in
  tests/db/reminders.test.ts) → POST /api/cron/reminders (CRON_SECRET) → web-push. Message text lives in
  `src/lib/reminders/messages.ts` and must never contain health data. Vault secrets: reminders_url, cron_secret.
- iPhone Shortcuts: personal access tokens (`fp_…`, only SHA-256 hashes stored, `src/lib/shortcuts/tokens.ts`).
  Routes /api/shortcuts/{weight,food,health} (`handleShortcut` in route.server.ts) validate with zod, then call
  token-scoped SECURITY DEFINER functions (`shortcut_*`, rate limit 120/h in `private.token_user`), because a
  Shortcut has no session and the app never uses the service-role key. Keep calorie maths in TypeScript.
- Apple Watch / Health auto-sync: the "FitPlan Sync" Shortcut posts active energy, steps, weight and today's workouts to
  /api/shortcuts/health → `shortcut_health_sync()` (workouts normalised in `src/lib/activity/shortcutSync.ts`, deduped by
  external id and by same type ±1 min against export imports). The app starts the Shortcut via `shortcuts://run-shortcut`
  on open (`HealthAutoSync`, rules in `src/lib/health/autoSync.ts`: opt-in per device, iOS home-screen app only, ≥3 h apart,
  never during a live/edited workout) and from "Sync now" on Activity. Logout uploads queued sets first (`uploadBeforeLeaving`).
- Body progress: measurements (`src/lib/progress/measurements.ts`), photos in the private `progress-photos` bucket
  under `<user id>/` (re-encoded in the browser to strip metadata; shown via 10-minute signed URLs; storage
  policies tested in PGlite and the integration suite). Weekly check-in numbers, wins and watch-outs are decided in
  `src/lib/progress/weekly.ts`; "Explain my week" only words them (AI feature `weekly_summary`).
- Local Supabase: `supabase start -x realtime,imgproxy,edge-runtime,logflare,vector` (storage is needed).
- Deploy: docs/deploy.md. Env is checked at startup (`src/lib/env.ts`); security headers in `src/lib/security`.

- Recipes (`src/lib/food/recipes.ts`): ingredients stored with per-unit snapshots; per-serving nutrition always
  computed in code; logging writes source 'recipe'. Meal plans (`src/lib/food/planner.ts`): deterministic beam
  search over past meals, saved meals and recipes for the open meals; `logMealPlan` re-reads every pick from the DB.
- Food screens (Phase 11, HealthifyMe-style in our own design): five meals (`MEALS`: breakfast, morning_snack, lunch,
  evening_snack, dinner; old/Shortcuts "snack" = evening snack via a DB trigger) with budgets from `mealBudgets()`
  (25/10/30/10/25, never stored). Built-in Indian foods live in `src/data/indian-foods.json` (approximate IFCT/USDA
  per 100 g, household servings, aliases); `searchBuiltin` puts them first, and logging/recipes recompute their
  numbers on the server from the list (source `builtin`, id = slug). Optional fibre/sugar/sodium snapshots per unit.
  Water: `water_logs` (one row per glass) + `profiles.water_goal_ml`; "burned" on Food = `activityBurned()`.
- Your data (More → Your data): /api/export builds a ZIP of CSVs page by page (Supabase returns ≤1,000 rows a
  request; keep it under Vercel's ~4.5 MB response cap: no photos server-side; the browser zips photos itself).
  Add new user tables to `EXPORT_TABLES` unless they hold secrets. Delete account = Storage files first, then
  `delete_my_account()` (cascade). Backups: `npm run db:backup` (encrypted, to ~/FitPlan Backups).

- Apple Watch (Phase 12, docs/watch.md): standalone SwiftUI app in `watch/` (XcodeGen `project.yml`; logic in the
  `watch/FitPlanCore` Swift package, `swift test`). Pairing gives the watch its OWN Supabase session: the phone confirms the
  password, opens a separate session and hands its refresh token over with a one-time code (AES-GCM with a key from the code,
  only the code hash stored, 10 min, `watch_claim_pairing()` with a per-address limit). `/api/watch/*` use that bearer token
  (RLS applies) and accept it only while the session is listed in `watch_devices`; `watch_sign_out()` deletes the auth session.
  Workout logic is shared with the server actions via `src/lib/workouts/service.server.ts` (never duplicate it for the watch).
  Units must match `tests/fixtures/units-parity.json` on both sides. Watch workouts go to Apple Health as strength training;
  the Health sync skips strength workouts within 3 min of a gym session and the export import skips source "FitPlan".

- Watch Shortcuts ("Log next set", "What's next"): `/api/shortcuts/watch/{next,log-next}` via `handleWatchShortcut`
  (`src/lib/watch/shortcutAuth.server.ts`). A `fw_` key (hash in `watch_devices.key_hash`, kind 'shortcut') maps to its own
  Supabase session, sealed with `WATCH_KEY_SECRET` in `token_blob` (`watch_key_session()` / `watch_key_store()`, anon only;
  store through a fresh anon client after refreshSession). Next-set rules in `src/lib/watch/next.ts`. One signed Shortcut (menu: Log next set / What's next):
  `node scripts/make-watch-shortcuts.mjs` → `public/shortcuts/FitPlan.shortcut` (served as an attachment); the Add button copies
  the key first, so setup is one tap, Paste, Add Shortcut.

- Phase 13 (docs/phase-13-plan.md): functions run in Mumbai (`vercel.json` regions bom1, next to Supabase). Profile at
  /more/profile (`src/lib/validation/profile.ts`; password change checks the current password with a separate client).
  Muscle recovery map `src/lib/workouts/recovery.ts` + `RecoveryMap` on Workout. Daily score `src/lib/progress/dailyScore.ts`
  (only parts with data count) on Today; achievements `src/lib/progress/achievements.ts` (computed, never stored) at
  /progress/achievements. "Close the gap" ideas `src/lib/food/suggest.ts` → /food/add?pick=… (server recomputes on log).
  Fasting `fasting_logs` (one open fast) + `src/lib/fasting`, /food/fasting; long fasts and under-18s flagged, not blocked.
  USDA/OFF give fibre/sugar/sodium (`cleanExtra100g`); activity day labels/counts use fixed formatters (no hydration drift).
  e2e checks new screens never scroll sideways at phone width.

## Security & privacy
- RLS on every user table, with policies `to authenticated` keyed on `(select auth.uid())`.
  Every new user table gets a cross-user isolation test in `tests/integration`.
- No health data in logs, error messages, or analytics. Log via `logFailure()`/`safeErrorInfo()` (src/lib/log.ts);
  tests/privacy/logging.test.ts fails on any console call that could print values.
- `.env.local` never committed; keep `.env.example` updated with placeholder names.
- Service-role key is for integration tests only — never imported by app code.

## Environment notes
- Node is 20.11 → Vitest pinned to v3 / Vite 6 and jsdom to v26 (newer need Node ≥ 20.19 or 22). Upgrade Node to 22 LTS to unpin.
- DB tests: `tests/db` runs the real migrations in PGlite (embedded Postgres) inside `npm test`; keep `tests/db/supabase-stub.sql` in sync with what Supabase provides.

- Phase 15 (Hevy parity, docs/design/hevy-gap.md tiers 1–2): one schema migration `20261223000000_hevy_parity.sql`.
  Workout settings live in `profiles.workout_settings` (jsonb; shape, defaults and lenient parsing in
  `src/lib/workouts/settings.ts`, strict save schema `workoutSettingsInputSchema`, read with `getWorkoutSettings`), edited at
  /more/workout-settings (rest, warm-up rest, drop-set rest via `restAfterSet()`, sound, vibration, RPE, wake lock, first day
  of week, "previous" source, superset auto-scroll, your plates/bars, warm-up steps). Custom exercises are archived
  (`exercises.archived_at`, custom only), never deleted. Library seed is now `20261223000100_exercise_library_2.sql` (~250).
  Routine library `src/data/routine-library.json` (Explore); share links store only the token hash in `routine_shares`, read
  publicly via `shared_routine()` at /r/[token]. Workout photos: `workout_photos` + bucket folder `<user id>/workouts/`.
  CSV import at /more/data/import (parsed in the browser; `workout_logs.import_batch` allows undo). Measurements add
  shoulders/forearm/calf and `profiles.length_unit` (cm/in). Share-as-image is a client canvas (nothing uploaded).
  Not built: social, Strava, rest-over push, Apple Health save from phone workouts, exercise drawings.

- Phase 16 (extras; migrations `20261224000000_phase16_extras.sql` + `20261224000100_phase16_followups.sql`):
  exercise demos are animated SVG drawn in code (`src/lib/exercises/demo/**`: skeleton + IK, ~147 motion families, every library
  slug mapped in `mapping.ts`; `ExerciseDemo`/`ExerciseHowTo`; large view framed by `demoStage`, thumbnails by `demoBounds`;
  honours reduced motion). Custom exercises may carry a picture (`exercises.image_path`, own folder only). Rest-over push:
  `rest_alerts` (one row per user) + pg_cron `send-rest-alerts` every 10 s → /api/cron/rest-alerts. Health save of phone
  workouts: `shortcut_health_pending/mark_saved` (token-only; `workout_logs.logged_from`, `health_saved_at`). Strava:
  `src/lib/strava/**`, /more/connections, tokens sealed in `strava_connections.token_blob` (needs STRAVA_* env; hidden without);
  imports use activity source 'strava' / `strava-<id>`. Read API `/api/v1/*` via `api_read()` with keys marked "Can read my data"
  (docs/api.md). Plateau hints + "Exercises to avoid" (`workout_settings.avoidExercises`), "Ask coach about this workout"
  (AI feature `workout_review`, own quota), place tag (`workout_logs.place`), FitPlan keypad (`settings.keypad = "app"`).
  Token-only SECURITY DEFINER functions must `revoke execute ... from authenticated` (Supabase grants it by default).
  Server/browser text must not use locale date formatting (use `src/lib/activity/format.ts`).

- Phase 17 (Phase 16 gaps; migrations `20261225000000_health_weight.sql`, `20261225000100_rest_alert_device.sql`): Health save
  Shortcut file `public/shortcuts/FitPlan-Health.shortcut` (`node scripts/make-health-shortcut.mjs [url]`; pending rows carry the
  latest weigh-in). Watch finishes auto-upload to Strava. Rest alerts target the resting device (`rest_alerts.endpoint`, only one
  of the user's own push_subscriptions, else all devices). Custom exercises: demo family guessed from muscle/equipment, own picture
  in the picker, picture on create. History "Where" filter searches all history (paged). Plan sessions swap avoided exercises at
  start; plateau hints cover duration, distance, weight-distance and assisted (lower assistance is better).

- Phase 18 (demo figure): the figure is drawn in `drawFigure` (`src/lib/exercises/demo/engine.ts`): tapered limbs with round
  joints, a shaped torso, an outline under each part, a highlight, far limbs darker, floor band and shadow. The worked muscle
  (`DemoSpec.muscle`, from primary_muscle) is tinted orange and other muscles (`otherMuscles`) softly, via `MUSCLE_SPOTS`;
  keyframes/joints are untouched. Colours are `--demo-*` tokens in globals.css (light/dark). `DemoFrame` merges same-colour
  figure shapes into one clockwise path (`mergeShapes`) so lists of thumbnails stay light; thumbnails rest on `STILL_AT`.
  Review sheets of all families: `E2E_SHOTS=<dir> npx playwright test tests/e2e/demo-sheet.shots.spec.ts` (SHEET_ONLY=ids);
  app frames: `tests/e2e/demos.shots.spec.ts` (DEMO_LIST, FRAMES, E2E_DARK).

- Phase 19 (docs/phase-19-plan.md): My equipment: `profiles.workout_settings.equipment` (`{ place, items[] }`, lenient
  `parseEquipment`; missing = big gym with everything, so nothing is filtered). Pure logic `src/lib/training/equipment.ts`
  (`defaultsForPlace`, `canDo`/`needsFor`: own equipment + `EXTRA_NEEDS` by slug for bar/bench/station/load, tested against
  every library slug; `markUnavailable`, `unavailableInPlan`). Every `buildProgram` call passes `programPrefs(settings)`
  (avoid + equipment). `selectSessionExercises` per slot: owned → owned from the whole library → owned but avoided → the
  original (never dropped; screens mark it via `canDo`, nothing stored). Default settings give byte-identical programs
  (`__fixtures__/programs-before-equipment.json` hashes, captured before the change). "Where you train" in Workout
  settings; a changed list offers "Rebuild my plan?" (`rebuildPlanForEquipment`: new plan version like a schedule change,
  routines untouched; no version when `sameProgramExercises` says nothing would change); `EquipmentPlanNote` on Workout and the plan page. Replace picker (logger, routine editor; not the
  past-workout editor) has "Only what I have" (on by default, shown only when something is marked).
  Quick workout: pure `src/lib/training/quick.ts` (`buildQuickWorkout(choices, context)`; choices/labels/zod schema in
  client-safe `quickChoices.ts`). Uses the plan builder's `candidates`/`rotatingPick`/`prescribe` (variant 0 = the plan's
  picks; Shuffle = variant+1; a swap takes the n-th option not already in the workout, after that slot's pick), only doable + non-avoided moves (slot skipped if none, `short` flags
  it; never a move you can't do), not-fresh recovery muscles deferred while another slot fits; trimmed to ≤ minutes + 3.
  `previewQuickWorkout`/`startQuickWorkout` (`workout/quickActions.ts`) rebuild from validated choices on the server
  (`quick.server.ts`: level, equipment, avoid, recovery) and start via `startWorkoutFor` kind "quick" (no session/routine:
  the queue doesn't move; targets from overload history; finisher target/note = chosen minutes, `withFinisherTarget`). `QuickWorkoutSheet` in Quick start.
  Body estimates (Progress → Body, under Measurements): pure `src/lib/progress/bodyEstimates.ts` (Navy body fat in cm or in,
  men waist−neck, women +hips; BMI + adult 18.5–24.9 weight range; FFMI + 1.8 m normalised) computed on the page from profile
  sex/height/DOB, measurement rows and weigh-ins (nothing stored). Navy uses only days with all sites; FFMI takes the newer of the
  Navy estimate or a weigh-in body_fat_pct. Low results flagged (men < 6 %, women < 14 %, BMI < 18.5), never clamped; under 18:
  no adult range, no FFMI. `BodyEstimatesCard` (server-safe); the Navy trend is a table in the card, not on the per-site cm/in chart.
  Training focus: `plans.training_focus` (muscle/strength/fat_loss/general, default 'muscle', check constraint; migration
  `20261226000000_training_focus.sql`). Values + `focusChanges` in `src/lib/training/focus.ts`; it changes only `prescribe`
  (sets × reps × rest; 'muscle' = the old numbers, proven against the golden hashes; beginners keep their ranges except
  Strength main lifts 5–8). Chosen on the onboarding Training step (`trainingFocus`, zod default 'muscle'), stored by
  `toPlanInsert`, carried to new versions by `planWithSchedule`/`adjustedPlan`, read back by `programInputFromPlan` (unknown
  = muscle), shown in the plan page's Training card. Quick workouts stay on 'muscle'. No superset suggestions (programs have
  no superset field).
