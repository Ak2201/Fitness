# FitPlan

Personal fitness app: workout planning and logging, food and calorie tracking, activity and Apple Health data.

## Stack
Next.js 16 (App Router) · TypeScript · Tailwind v4 · shadcn/ui · Supabase (Postgres, RLS, email auth) · zod · Vitest

## Setup (hosted Supabase dev project)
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
| `npm test` | Unit tests (nutrition math, validation, helpers) |
| `npm run test:db` | RLS isolation tests against the project in `.env.local` (creates and deletes two throwaway users) |
| `npm run lint` | ESLint |
| `npm run build` | Production build |
| `npm run db:push` | Apply new migrations to the linked project |
| `npm run db:types` | Regenerate `src/types/database.ts` from the linked project |
| `npm run db:seed-exercises` | Regenerate the exercise seed migration from `src/data/exercises.json` |

## Layout
- `src/lib/nutrition/`: pure, unit-tested calculation functions (BMR, TDEE, targets, macros, timeline, safety flags)
- `src/lib/training/`: pure, unit-tested program generator (split, session size, exercise selection, schedule, progression, cardio)
- `src/lib/food/`: food search converters (USDA, Open Food Facts), nutrition math, recent foods; `/api/foods/*` routes
- `src/data/exercises.json`: the exercise library (source of truth; seeded into the `exercises` table)
- `src/lib/validation/`: zod schemas shared by forms and server actions
- `src/app/(auth)`: sign up / log in · `src/app/onboarding`: plan wizard · `src/app/(app)`: signed-in app (Today, Food, Workout, Progress, More, Plan)
- `supabase/migrations/`: schema + RLS policies

This is not medical advice.
