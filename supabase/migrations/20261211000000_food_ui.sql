-- Phase 11: HealthifyMe-style food screens.
-- 1. Five meal slots: morning and evening snacks replace the single "snack" (old rows become evening snacks).
-- 2. Optional fibre / sugar / sodium snapshots per unit (new logs only; old rows stay null).
-- 3. A built-in food list ('builtin' source; the id is the food's slug in the app's JSON list).
-- 4. Water: one row per glass (or amount) logged, plus a daily goal on the profile.

-- 1. Meal slots -------------------------------------------------------------------------------------
alter table public.food_logs drop constraint food_logs_meal_check;
update public.food_logs set meal = 'evening_snack' where meal = 'snack';
alter table public.food_logs add constraint food_logs_meal_check
  check (meal in ('breakfast', 'morning_snack', 'lunch', 'evening_snack', 'dinner'));

-- Shortcuts may still send "snack": it means the evening snack.
create or replace function private.normalize_meal() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.meal = 'snack' then new.meal := 'evening_snack'; end if;
  return new;
end $$;
create trigger food_logs_normalize_meal
  before insert or update of meal on public.food_logs
  for each row execute function private.normalize_meal();

-- 2. Extra nutrients (per one unit, like the other snapshots) --------------------------------------
alter table public.food_logs
  add column unit_fiber_g   numeric(10, 4) check (unit_fiber_g >= 0),
  add column unit_sugar_g   numeric(10, 4) check (unit_sugar_g >= 0),
  add column unit_sodium_mg numeric(10, 4) check (unit_sodium_mg >= 0);

-- 3. Built-in foods -------------------------------------------------------------------------------
alter table public.food_logs drop constraint food_logs_source_check;
alter table public.food_logs add constraint food_logs_source_check
  check (source in ('usda', 'off', 'custom', 'quick_add', 'recipe', 'builtin'));

-- 4. Water --------------------------------------------------------------------------------------------
alter table public.profiles
  add column water_goal_ml integer not null default 2500 check (water_goal_ml between 500 and 6000);

create table public.water_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  logged_on  date not null,
  ml         integer not null check (ml between 1 and 2000),
  created_at timestamptz not null default now()
);
create index water_logs_user_day_idx on public.water_logs (user_id, logged_on);

alter table public.water_logs enable row level security;
create policy water_logs_select on public.water_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy water_logs_insert on public.water_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy water_logs_delete on public.water_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on function private.normalize_meal() from public, anon, authenticated;
