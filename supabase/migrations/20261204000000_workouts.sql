-- Phase 4: logged workouts and sets.

-- ============================================================================
-- workout_logs: one row per workout. finished_at null = in progress.
-- ============================================================================
create table public.workout_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- kept as history if the program is regenerated (session deleted)
  session_id   uuid references public.program_sessions (id) on delete set null,
  name         text not null check (char_length(name) between 1 and 40),
  performed_on date not null,
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  is_deload    boolean not null default false,
  notes        text check (char_length(notes) <= 500),
  created_at   timestamptz not null default now(),
  check (finished_at is null or finished_at >= started_at)
);
create index workout_logs_user_started_idx on public.workout_logs (user_id, started_at desc);
-- At most one workout in progress per user.
create unique index workout_logs_one_open_idx on public.workout_logs (user_id) where finished_at is null;

-- ============================================================================
-- workout_sets
-- ============================================================================
create table public.workout_sets (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_log_id  uuid not null references public.workout_logs (id) on delete cascade,
  exercise_slug   text not null references public.exercises (slug),
  position        smallint not null check (position between 1 and 20),
  set_number      smallint not null check (set_number between 1 and 20),
  weight_kg       numeric(6, 2) not null check (weight_kg between 0 and 1000),
  reps            smallint not null check (reps between 0 and 100),
  rpe             numeric(3, 1) check (rpe between 5 and 10 and rpe * 2 = floor(rpe * 2)),
  is_warmup       boolean not null default false,
  target_rep_min  smallint check (target_rep_min between 1 and 50),
  target_rep_max  smallint check (target_rep_max between 1 and 50),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (target_rep_min is null or target_rep_max is null or target_rep_min <= target_rep_max),
  unique (workout_log_id, exercise_slug, set_number)
);
create index workout_sets_user_exercise_idx on public.workout_sets (user_id, exercise_slug, created_at desc);
create index workout_sets_log_idx on public.workout_sets (workout_log_id);

create trigger workout_sets_set_updated_at
  before update on public.workout_sets
  for each row execute function public.set_updated_at();

-- ============================================================================
-- RLS: owner-only; sets may only attach to the caller's own workouts
-- ============================================================================
alter table public.workout_logs enable row level security;
alter table public.workout_sets enable row level security;

create policy workout_logs_select on public.workout_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy workout_logs_insert on public.workout_logs
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and (session_id is null or exists (
      select 1 from public.program_sessions s where s.id = session_id and s.user_id = (select auth.uid())
    ))
  );
create policy workout_logs_update on public.workout_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (session_id is null or exists (
      select 1 from public.program_sessions s where s.id = session_id and s.user_id = (select auth.uid())
    ))
  );
create policy workout_logs_delete on public.workout_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy workout_sets_select on public.workout_sets
  for select to authenticated using ((select auth.uid()) = user_id);
create policy workout_sets_insert on public.workout_sets
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid()))
  );
create policy workout_sets_update on public.workout_sets
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid()))
  );
create policy workout_sets_delete on public.workout_sets
  for delete to authenticated using ((select auth.uid()) = user_id);
