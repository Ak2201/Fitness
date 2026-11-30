# FitPlan

Personal fitness app: workout planning and logging, food and calorie tracking, activity and Apple Health data.

## Stack
Next.js 16 (App Router) · TypeScript · Tailwind v4 · shadcn/ui · Supabase (Postgres, RLS, email auth) · zod · Vitest

## Local setup
1. Install Docker Desktop (or OrbStack) and start it.
2. `npm install`
3. `supabase start`, then copy the URL, Publishable key and Secret key from `supabase status` into `.env.local` (see `.env.example`).
4. `npm run dev` → http://localhost:3000
5. Confirmation emails land in the local mail inbox shown by `supabase status` (Mailpit, usually http://127.0.0.1:54324).

## Scripts
| Command | What it does |
|---|---|
| `npm test` | Unit tests (nutrition math, validation, helpers) |
| `npm run test:db` | RLS isolation tests against local Supabase (skips if it isn't running) |
| `npm run lint` | ESLint |
| `npm run build` | Production build |
| `supabase db reset` | Re-apply migrations to the local DB |
| `supabase gen types typescript --local > src/types/database.ts` | Regenerate DB types |

## Layout
- `src/lib/nutrition/`: pure, unit-tested calculation functions (BMR, TDEE, targets, macros, timeline, safety flags)
- `src/lib/validation/`: zod schemas shared by forms and server actions
- `src/app/(auth)`: sign up / log in · `src/app/onboarding`: plan wizard · `src/app/(app)`: signed-in app (Today, Food, Workout, Progress, More, Plan)
- `supabase/migrations/`: schema + RLS policies

This is not medical advice.
