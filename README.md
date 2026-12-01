# FitPlan

Personal fitness app: workout planning and logging, food and calorie tracking, activity and Apple Health data.

## Stack
Next.js 16 (App Router) · TypeScript · Tailwind v4 · shadcn/ui · Supabase (Postgres, RLS, email auth) · zod · Vitest

## Setup: local (Docker or OrbStack)
1. Start Docker or OrbStack, then `supabase start` (first run downloads images).
2. Copy `.env.example` to `.env.local` and fill in the URL, publishable key and secret key from `supabase status`.
3. `npm run dev` → http://localhost:3000. Confirmation emails land in Mailpit at http://127.0.0.1:54324.

## Setup: hosted Supabase dev project
1. Create a free project at supabase.com and note its project ref (the `xxxx` in `https://xxxx.supabase.co`).
2. `npm install`, then `cp .env.example .env.local` and fill in the URL, Publishable key and Secret key from **Project Settings → API Keys**.
3. `supabase login`, then `supabase link --project-ref <ref>` (asks for the database password).
4. `npm run db:push` applies `supabase/migrations/` to the project.
5. `supabase config diff`, then `supabase config push` sends the auth settings in `supabase/config.toml` (site URL, redirect URLs, email confirmation, confirmation email template).
6. `npm run dev` → http://localhost:3000

Hosted Supabase's built-in email sender is rate-limited (a few emails per hour), which is fine for a single user. Add custom SMTP before inviting others.

## Scripts
| Command | What it does |
|---|---|
| `npm test` | Unit, component and embedded-Postgres (PGlite) migration/RLS tests |
| `npm run test:db` | RLS isolation tests against the project in `.env.local` (creates and deletes two throwaway users) |
| `npm run test:e2e` | Playwright smoke test (sign up → onboarding → log a set) against the project in `.env.local`; skips if unset. Set `E2E_BASE_URL` to reuse a running dev server |
| `npm run lint` | ESLint |
| `npm run build` | Production build |
| `npm run db:push` | Apply new migrations to the linked project |
| `npm run db:types` | Regenerate `src/types/database.ts` from the linked project |
| `npm run db:seed-exercises` | Regenerate the exercise seed migration from `src/data/exercises.json` |

## Layout
- `src/lib/nutrition/`: pure, unit-tested calculation functions (BMR, TDEE, targets, macros, timeline, safety flags)
- `src/lib/training/`: pure, unit-tested program generator (split, session size, exercise selection, schedule, progression, cardio)
- `src/lib/food/`: food search converters (USDA, Open Food Facts), nutrition math, recent foods; `/api/foods/*` routes
- `src/lib/workouts/`, `src/lib/progress/`: e1RM, weight suggestions, workout summary, 7-day average and trend
- `src/lib/activity/`: MET estimates (2024 Compendium), Apple Health export reader (streaming, runs in `src/workers/`), daily calorie balance
- `src/lib/ai/`, `src/lib/adaptive/`: AI features (typed food logging, coach, weekly calorie check). Claude is called only from server routes/actions; decisions and nutrition numbers come from code, not the model
- `src/data/exercises.json`: the exercise library (source of truth; seeded into the `exercises` table)
- `src/lib/validation/`: zod schemas shared by forms and server actions
- `src/app/(auth)`: sign up / log in · `src/app/onboarding`: plan wizard · `src/app/(app)`: signed-in app (Today, Food, Workout, Progress, More, Plan)
- `supabase/migrations/`: schema + RLS policies

This is not medical advice.
