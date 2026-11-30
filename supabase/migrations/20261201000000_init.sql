-- Phase 1: profiles, body_metrics, plans with RLS.
-- Every user table: RLS enabled, policies only for `authenticated`, keyed on (select auth.uid()).

-- ============================================================================
-- profiles: one row per auth user, created automatically on sign-up
-- ============================================================================
create table public.profiles (
  id               uuid primary key references auth.users (id) on delete cascade,
  display_name     text check (char_length(display_name) <= 80),
  date_of_birth    date check (date_of_birth > date '1900-01-01'),
  sex              text check (sex in ('male', 'female')),
  height_cm        numeric(5, 1) check (height_cm between 100 and 250),
  activity_level   text check (activity_level in ('sedentary', 'light', 'moderate', 'very_active')),
  experience_level text check (experience_level in ('beginner', 'intermediate', 'advanced')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

-- ============================================================================
-- body_metrics: one weigh-in per user per day
-- ============================================================================
create table public.body_metrics (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_on   date not null default current_date,
  weight_kg     numeric(5, 2) not null check (weight_kg between 25 and 350),
  body_fat_pct  numeric(4, 1) check (body_fat_pct between 2 and 70),
  created_at    timestamptz not null default now(),
  unique (user_id, measured_on)
);
create index body_metrics_user_date_idx on public.body_metrics (user_id, measured_on desc);

-- ============================================================================
-- plans: versioned; regenerating inserts a new version, old ones are kept
-- ============================================================================
create table public.plans (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null default auth.uid() references auth.users (id) on delete cascade,
  version              int  not null check (version > 0),
  goal                 text not null check (goal in ('lose', 'maintain', 'gain')),

  -- goal inputs
  start_weight_kg      numeric(5, 2) not null check (start_weight_kg between 25 and 350),
  target_weight_kg     numeric(5, 2) check (target_weight_kg between 25 and 350),
  target_body_fat_pct  numeric(4, 1) check (target_body_fat_pct between 2 and 70),
  weekly_rate_kg       numeric(3, 2) not null default 0 check (weekly_rate_kg between 0 and 2),
  target_date          date,

  -- computed numbers (from src/lib/nutrition/buildPlan.ts)
  bmr                  int not null check (bmr > 0),
  tdee                 int not null check (tdee > 0),
  calorie_target       int not null check (calorie_target > 0),
  protein_g            int not null check (protein_g >= 0),
  fat_g                int not null check (fat_g >= 0),
  carb_g               int not null check (carb_g >= 0),
  safety_flags         text[] not null default '{}'
    check (safety_flags <@ array['DEFICIT_CAPPED', 'SURPLUS_CAPPED', 'BELOW_SAFE_MINIMUM',
                                 'CARBS_NEGATIVE', 'AGGRESSIVE_RATE', 'UNDER_18']),

  -- training preferences
  training_days        smallint not null check (training_days between 1 and 7),
  minutes_per_session  smallint not null check (minutes_per_session between 15 and 180),
  -- keep in sync with CARDIO_TYPES in src/lib/validation/onboarding.ts
  cardio_types         text[] not null default '{}'
    check (cardio_types <@ array['walking', 'running', 'cycling', 'swimming', 'rowing',
                                 'elliptical', 'hiit', 'badminton', 'other']),

  created_at           timestamptz not null default now(),
  unique (user_id, version)
);
create index plans_user_version_idx on public.plans (user_id, version desc);

-- ============================================================================
-- Row Level Security
-- ============================================================================
alter table public.profiles     enable row level security;
alter table public.body_metrics enable row level security;
alter table public.plans        enable row level security;

-- profiles (keyed on id)
create policy profiles_select on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy profiles_insert on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy profiles_update on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy profiles_delete on public.profiles
  for delete to authenticated using ((select auth.uid()) = id);

-- body_metrics
create policy body_metrics_select on public.body_metrics
  for select to authenticated using ((select auth.uid()) = user_id);
create policy body_metrics_insert on public.body_metrics
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy body_metrics_update on public.body_metrics
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy body_metrics_delete on public.body_metrics
  for delete to authenticated using ((select auth.uid()) = user_id);

-- plans
create policy plans_select on public.plans
  for select to authenticated using ((select auth.uid()) = user_id);
create policy plans_insert on public.plans
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy plans_update on public.plans
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy plans_delete on public.plans
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ============================================================================
-- Triggers
-- ============================================================================

-- Create an empty profile row whenever a user signs up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles.updated_at current.
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Functions are not callable through the API directly.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_updated_at()  from public, anon, authenticated;
