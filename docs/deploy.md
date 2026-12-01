# Going online

The app runs on three free services: **Supabase** (database and sign-in), **GitHub** (the code) and
**Vercel** (the website). You create the accounts and paste the keys; Claude does the rest and
shows you every database or settings change before it's applied.

Keys never go in chat, in git, or in screenshots. `.env*` files are git-ignored.

## 0. Before you start (optional, recommended)

Upgrade your Mac to Node 22 LTS (Vercel runs 22). Then the old test-tool pins can be removed.

## 1. Create the Supabase project (you)

1. <https://supabase.com/dashboard> → **New project**. Use a new project only for this app,
   never one of your other apps' projects.
2. Pick the region closest to you. Save the database password in your password manager.
3. When it's ready: **Project Settings → API Keys** and **Data API**. Create a file named
   `.env.hosted` in the project folder (next to `.env.local`) with:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   SUPABASE_SECRET_KEY=sb_secret_...
   ```

   Keep `.env.local` as it is: it points at the local database for development. `.env.hosted`
   is only used when Claude tests against the online project.

> Free-plan email: Supabase's built-in email sender has a very low hourly limit and only sends to
> members of your Supabase organization. That's fine for you alone. Before inviting anyone else,
> set up a custom email sender (Authentication → Emails → SMTP).

## 2. Create the GitHub repository (you)

<https://github.com/new> → name it (e.g. `fitness-app`), **Private**, no README. Tell Claude the
repository name. Claude merges the finished phases into `main` and pushes, after asking you.

## 3. Create the Vercel project (you)

1. <https://vercel.com/new> → import the GitHub repository. Framework: Next.js (detected).
2. **Environment Variables** (Production and Preview):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | same as in `.env.hosted` |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | same as in `.env.hosted` |
   | `ANTHROPIC_API_KEY` | from <https://platform.claude.com/> (AI features) |
   | `USDA_FDC_API_KEY` | optional, from <https://api.data.gov/signup/> |
   | `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | reminders: Claude generates these with you in step 4 |
   | `CRON_SECRET` | reminders: a random 32+ character string (step 4) |

   **Never add `SUPABASE_SECRET_KEY` to Vercel.** The app refuses to start if it's there.
3. Deploy. Tell Claude the address Vercel gives you (e.g. `https://fitness-app-xyz.vercel.app`).

## 4. Connect and upload (Claude, with your OK at each step)

1. `supabase link --project-ref <ref>` (asks for the database password: you type it).
2. Fill in the `[remotes.production]` block at the end of `supabase/config.toml` with the project
   ref and the Vercel address, so sign-up emails link to the website, not localhost.
3. `supabase db push` → shows the migrations, you confirm.
4. `supabase config diff`, then `supabase config push` → shows auth settings and the email
   template, you confirm.
5. `npm run db:types:remote` → checks the online schema matches the code.
6. Online privacy test: `set -a; . ./.env.hosted; set +a; npm run test:db`
   (user A can't see user B's rows, on the real project).
7. Browser test against the website: `E2E_BASE_URL=https://<your-app>.vercel.app npm run test:e2e`.
   It creates a throwaway user and deletes it.
8. Reminders: generate the VAPID keys (`npx web-push generate-vapid-keys`) and a `CRON_SECRET`
   (`openssl rand -hex 32`) on your Mac; you paste them into Vercel. Then, in the Supabase SQL editor,
   store the address and the same secret in Vault (values typed by you, never in git):

   ```sql
   select vault.create_secret('https://<your-app>.vercel.app/api/cron/reminders', 'reminders_url');
   select vault.create_secret('<the CRON_SECRET>', 'cron_secret');
   ```

   The database job (every 15 minutes) does nothing until both exist.
9. One real AI call per feature (food text parse, coach, weekly explanation), checking the usage
   is recorded and nothing health-related is logged.

## 5. Check yourself

On your phone: sign up with your real email, confirm it, go through onboarding, log a meal and a
workout. Then add the site to your home screen (Stage 2 makes that a proper app).

## Later changes

- Code: push to `main` → Vercel deploys automatically. Other branches get preview addresses.
- Database: new migration files → `supabase db push` (always shows the list first).
- Auth settings: edit `supabase/config.toml` → `supabase config diff` → `supabase config push`.

## Backups

The free Supabase plan keeps no backups you can download. Every few weeks, on your Mac:

```
npm run db:backup
```

It asks for the database password (from step 1), then a backup passphrase. Save that passphrase in your
password manager. The encrypted file goes to `~/FitPlan Backups/`. To read one:
`npm run db:backup:open -- "<file>"` (delete the opened folder afterwards; it's your health data).
Photos aren't in the backup: download them from More → Your data → Download photos.
