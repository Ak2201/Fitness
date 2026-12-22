-- Phase 13: intermittent fasting timer. One row per fast: when it started, the goal, and when it ended (null while
-- it's running; at most one running fast per person). Durations and streaks are worked out in TypeScript
-- (src/lib/fasting); unusual goals are flagged in the app, never blocked or changed here beyond sane bounds.

create table public.fasting_logs (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  started_at  timestamptz not null,
  ended_at    timestamptz,
  goal_hours  numeric(4, 1) not null check (goal_hours between 1 and 168),
  created_at  timestamptz not null default now(),
  check (ended_at is null or ended_at > started_at),
  check (ended_at is null or ended_at <= started_at + interval '7 days'),
  check (started_at <= created_at + interval '5 minutes')
);
create index fasting_logs_user_started_idx on public.fasting_logs (user_id, started_at desc);
create unique index fasting_logs_one_open on public.fasting_logs (user_id) where ended_at is null;

alter table public.fasting_logs enable row level security;
create policy fasting_logs_select on public.fasting_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy fasting_logs_insert on public.fasting_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy fasting_logs_update on public.fasting_logs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy fasting_logs_delete on public.fasting_logs
  for delete to authenticated using ((select auth.uid()) = user_id);
