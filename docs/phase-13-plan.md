# Phase 13: standout features and finishing touches (branch `phase-13-standout`)

The user asked for the app to be "the best fitness app in the world", decided by Claude, web app first.
Scope is fixed to these 8 items; watch/Swift work is out of this round.

## Finish what's incomplete
1. **Faster pages**: server functions in Mumbai (`vercel.json` regions `bom1`), next to the Supabase database
   (they ran in Washington `iad1`, so every query crossed the world).
2. **Profile screen** (More → Profile, was "coming soon"): name, date of birth, sex, height, email shown,
   change password (current password checked first). Changing body details links to "Update my plan".
3. **Fibre, sugar and sodium** from USDA and Open Food Facts results (built-in foods already had them).
4. **Activity page** hydration warning fixed.

## New features (built from data the app already has)
5. **Muscle recovery map** (Workout tab): per-muscle load from the last days' working sets (primary 1, secondary ½),
   recovering over ~2–3 days; front/back body diagram in our own design; "fresh / recovering / worked" with a
   suggestion of what's ready to train. Pure logic in `src/lib/workouts/recovery.ts`.
6. **Daily score and achievements** (Today + Progress → Achievements): a 0–100 score for the day from calories in
   range, protein, training or rest day, water and steps (only parts with data count); badges worked out from
   history (never stored, like records). `src/lib/progress/dailyScore.ts`, `achievements.ts`.
7. **"Close the gap" food ideas** (Food): foods that fit the remaining calories and protein, from built-in foods and
   your frequent foods, deterministic; one tap opens Add food with it chosen. Numbers always from code.
8. **Intermittent fasting timer** (Food → Fasting): start/stop, 14/16/18 h presets, live progress, history and
   streak. Table `fasting_logs` (RLS, isolation test, export). Long fasts and under-18s are flagged, never blocked
   silently; "This is not medical advice." shown.

## Rules every item follows
Business logic in pure functions with tests first; zod on every input; server recomputes numbers; no health data in
logs; our own design and wording (no competitor branding); "This is not medical advice." wherever a recommendation
shows; unsafe values flagged, never clamped.

## Done when
`npm test`, `npm run lint`, `npm run build`, `npm run test:db` and the e2e suite pass on the merged branch.
Going live (deploy + live database update) waits for the user's go-ahead.
