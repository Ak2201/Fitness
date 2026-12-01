-- Phase 7: richer workout logging, custom exercises, chosen training days, goal-date history.

-- ============================================================================
-- exercises: the shared library (user_id null) plus each user's own custom exercises
-- ============================================================================
alter table public.exercises
  add column user_id    uuid references auth.users (id) on delete cascade,
  add column created_at timestamptz not null default now();
create index exercises_user_idx on public.exercises (user_id) where user_id is not null;

drop policy exercises_select on public.exercises;
create policy exercises_select on public.exercises
  for select to authenticated using (user_id is null or user_id = (select auth.uid()));
create policy exercises_insert on public.exercises
  for insert to authenticated with check (user_id = (select auth.uid()) and slug like 'custom-%');
create policy exercises_update on public.exercises
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and slug like 'custom-%');
create policy exercises_delete on public.exercises
  for delete to authenticated using (user_id = (select auth.uid()));
-- Writes are limited by the policies above to the caller's own custom rows; the library stays read-only.
grant insert, update, delete on public.exercises to authenticated;

-- ============================================================================
-- workout_sets: set types and the target each set was given (values at time of logging)
-- ============================================================================
alter table public.workout_sets
  add column set_type text not null default 'normal' check (set_type in ('warmup', 'normal', 'drop', 'failure')),
  add column target_weight_kg numeric(6, 2) check (target_weight_kg between 0 and 1000),
  add column target_reps smallint check (target_reps between 0 and 100);
update public.workout_sets set set_type = 'warmup' where is_warmup;
alter table public.workout_sets drop column is_warmup;
-- Kept for existing readers; always derived from set_type.
alter table public.workout_sets add column is_warmup boolean generated always as (set_type = 'warmup') stored;

-- Sets may only use exercises the caller can see (the library or their own custom ones).
drop policy workout_sets_insert on public.workout_sets;
drop policy workout_sets_update on public.workout_sets;
create policy workout_sets_insert on public.workout_sets
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.slug = exercise_slug)
  );
create policy workout_sets_update on public.workout_sets
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.slug = exercise_slug)
  );

-- ============================================================================
-- workout_logs: duration recorded when finished
-- ============================================================================
alter table public.workout_logs
  add column duration_seconds int check (duration_seconds between 0 and 86400);

-- ============================================================================
-- workout_exercises: the exercise list of one workout (copied from the program at start, then editable:
-- add, remove, replace, reorder, supersets, notes)
-- ============================================================================
create table public.workout_exercises (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_log_id  uuid not null references public.workout_logs (id) on delete cascade,
  position        smallint not null check (position between 1 and 30),
  exercise_slug   text not null references public.exercises (slug),
  target_sets     smallint not null check (target_sets between 1 and 20),
  rep_min         smallint check (rep_min between 1 and 50),
  rep_max         smallint check (rep_max between 1 and 50),
  rest_seconds    smallint not null default 90 check (rest_seconds between 0 and 600),
  superset_group  smallint check (superset_group between 1 and 15),
  notes           text check (char_length(notes) <= 300),
  check (rep_min is null or rep_max is null or rep_min <= rep_max),
  unique (workout_log_id, position) deferrable initially immediate,
  unique (workout_log_id, exercise_slug)
);
create index workout_exercises_log_idx on public.workout_exercises (workout_log_id);

alter table public.workout_exercises enable row level security;
create policy workout_exercises_select on public.workout_exercises
  for select to authenticated using ((select auth.uid()) = user_id);
create policy workout_exercises_insert on public.workout_exercises
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.slug = exercise_slug)
  );
create policy workout_exercises_update on public.workout_exercises
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.slug = exercise_slug)
  );
create policy workout_exercises_delete on public.workout_exercises
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ============================================================================
-- training_schedule: when the user can train and do each kind of cardio (one row per user)
-- ============================================================================
create table public.training_schedule (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  gym_days    smallint[] not null check (
    cardinality(gym_days) between 1 and 7 and gym_days <@ array[1, 2, 3, 4, 5, 6, 7]::smallint[]
  ),
  cardio_days jsonb not null default '{}' check (jsonb_typeof(cardio_days) = 'object'),
  updated_at  timestamptz not null default now()
);
create trigger training_schedule_set_updated_at
  before update on public.training_schedule
  for each row execute function public.set_updated_at();

alter table public.training_schedule enable row level security;
create policy training_schedule_select on public.training_schedule
  for select to authenticated using ((select auth.uid()) = user_id);
create policy training_schedule_insert on public.training_schedule
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy training_schedule_update on public.training_schedule
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy training_schedule_delete on public.training_schedule
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ============================================================================
-- exercise_prefs: per-exercise rest time, weight step and a sticky note
-- ============================================================================
create table public.exercise_prefs (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_slug text not null references public.exercises (slug) on delete cascade,
  rest_seconds  smallint check (rest_seconds between 0 and 600),
  increment_kg  numeric(4, 2) check (increment_kg > 0 and increment_kg <= 20),
  note          text check (char_length(note) <= 300),
  updated_at    timestamptz not null default now(),
  primary key (user_id, exercise_slug)
);
create trigger exercise_prefs_set_updated_at
  before update on public.exercise_prefs
  for each row execute function public.set_updated_at();

alter table public.exercise_prefs enable row level security;
create policy exercise_prefs_select on public.exercise_prefs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy exercise_prefs_insert on public.exercise_prefs
  for insert to authenticated with check (
    (select auth.uid()) = user_id and exists (select 1 from public.exercises e where e.slug = exercise_slug)
  );
create policy exercise_prefs_update on public.exercise_prefs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and exists (select 1 from public.exercises e where e.slug = exercise_slug));
create policy exercise_prefs_delete on public.exercise_prefs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ============================================================================
-- goal_projections: history of the re-projected goal date (one row per plan per day, with reasons)
-- ============================================================================
create table public.goal_projections (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id          uuid not null references public.plans (id) on delete cascade,
  projected_on     date not null,
  target_date      date,
  rate_kg_per_week numeric(4, 2) not null,
  basis            text not null check (basis in ('plan', 'energy', 'blend')),
  reasons          jsonb not null default '[]' check (jsonb_typeof(reasons) = 'array'),
  created_at       timestamptz not null default now(),
  unique (plan_id, projected_on)
);
create index goal_projections_user_idx on public.goal_projections (user_id, projected_on desc);

alter table public.goal_projections enable row level security;
create policy goal_projections_select on public.goal_projections
  for select to authenticated using ((select auth.uid()) = user_id);
create policy goal_projections_insert on public.goal_projections
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.plans p where p.id = plan_id and p.user_id = (select auth.uid()))
  );
create policy goal_projections_update on public.goal_projections
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.plans p where p.id = plan_id and p.user_id = (select auth.uid()))
  );
create policy goal_projections_delete on public.goal_projections
  for delete to authenticated using ((select auth.uid()) = user_id);
