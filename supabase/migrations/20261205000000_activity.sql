-- Phase 5: activities (manual + Apple Health), daily active energy, weigh-in source.

-- ============================================================================
-- activity_logs
-- ============================================================================
create table public.activity_logs (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  performed_on       date not null,
  started_at         timestamptz,
  type               text not null check (type in ('walking', 'running', 'cycling', 'swimming', 'rowing',
                                                   'elliptical', 'hiit', 'badminton', 'strength', 'yoga', 'other')),
  name               text check (char_length(name) <= 60),
  duration_min       numeric(6, 1) not null check (duration_min > 0 and duration_min <= 1440),
  intensity          text check (intensity in ('light', 'moderate', 'vigorous')),
  calories           numeric(6, 1) not null check (calories between 0 and 5000),
  calories_estimated boolean not null default true,
  met                numeric(4, 1) check (met > 0 and met <= 25),
  source             text not null default 'manual' check (source in ('manual', 'apple_health_import')),
  -- Apple workouts get a stable id so re-importing never duplicates them
  external_id        text check (external_id ~ '^ah-[0-9a-f]{16}$'),
  created_at         timestamptz not null default now(),
  check ((source = 'apple_health_import') = (external_id is not null)),
  unique (user_id, external_id)
);
create index activity_logs_user_day_idx on public.activity_logs (user_id, performed_on);

-- ============================================================================
-- daily_energy: imported active energy per day (already includes tracked workouts)
-- ============================================================================
create table public.daily_energy (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  logged_on   date not null,
  source      text not null default 'apple_health_import' check (source in ('apple_health_import')),
  active_kcal numeric(7, 1) not null check (active_kcal between 0 and 10000),
  updated_at  timestamptz not null default now(),
  primary key (user_id, logged_on, source)
);

-- ============================================================================
-- body_metrics: where a weigh-in came from (imports never overwrite manual entries)
-- ============================================================================
alter table public.body_metrics
  add column source text not null default 'manual' check (source in ('manual', 'apple_health_import'));

-- ============================================================================
-- RLS: owner-only
-- ============================================================================
alter table public.activity_logs enable row level security;
alter table public.daily_energy  enable row level security;

create policy activity_logs_select on public.activity_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy activity_logs_insert on public.activity_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy activity_logs_update on public.activity_logs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy activity_logs_delete on public.activity_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy daily_energy_select on public.daily_energy
  for select to authenticated using ((select auth.uid()) = user_id);
create policy daily_energy_insert on public.daily_energy
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy daily_energy_update on public.daily_energy
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy daily_energy_delete on public.daily_energy
  for delete to authenticated using ((select auth.uid()) = user_id);
