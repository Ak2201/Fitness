-- Phase 2: exercise library, generated weekly programs, training vs rest-day targets.

-- ============================================================================
-- exercises: shared, read-only library (seeded from src/data/exercises.json)
-- ============================================================================
create table public.exercises (
  slug              text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name              text not null check (char_length(name) between 2 and 80),
  primary_muscle    text not null,
  secondary_muscles text[] not null default '{}',
  equipment         text not null,
  pattern           text not null,
  mechanic          text not null check (mechanic in ('compound', 'isolation')),
  level             text not null check (level in ('beginner', 'intermediate', 'advanced')),
  instructions      text[] not null default '{}',
  updated_at        timestamptz not null default now()
);

alter table public.exercises enable row level security;
create policy exercises_select on public.exercises for select to authenticated using (true);
-- No write policies, and no write grants: only migrations change the library.
revoke insert, update, delete, truncate on public.exercises from anon, authenticated;

-- ============================================================================
-- plans: training vs rest-day targets (nullable for plans created before Phase 2)
-- ============================================================================
alter table public.plans
  add column training_day_calories int check (training_day_calories > 0),
  add column rest_day_calories     int check (rest_day_calories > 0),
  add column training_day_carb_g   int check (training_day_carb_g >= 0),
  add column rest_day_carb_g       int check (rest_day_carb_g >= 0);

-- ============================================================================
-- workout_programs: one generated program per plan
-- ============================================================================
create table public.workout_programs (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id            uuid not null unique references public.plans (id) on delete cascade,
  split              text not null check (split in ('full_body', 'upper_lower', 'ppl_upper_lower', 'push_pull_legs')),
  deload_every_weeks smallint not null check (deload_every_weeks between 4 and 12),
  progression        jsonb not null check (jsonb_typeof(progression) = 'object'),
  cardio_plan        jsonb not null check (jsonb_typeof(cardio_plan) = 'object'),
  created_at         timestamptz not null default now()
);
create index workout_programs_user_idx on public.workout_programs (user_id);

create table public.program_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  program_id   uuid not null references public.workout_programs (id) on delete cascade,
  day_of_week  smallint not null check (day_of_week between 1 and 7), -- 1 = Monday
  name         text not null check (char_length(name) between 1 and 40),
  kind         text not null check (kind in ('lifting', 'recovery')),
  session_type text check (session_type in ('full_body', 'upper', 'lower', 'push', 'pull', 'legs')),
  unique (program_id, day_of_week)
);
create index program_sessions_program_idx on public.program_sessions (program_id);

create table public.program_exercises (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id    uuid not null references public.program_sessions (id) on delete cascade,
  position      smallint not null check (position between 1 and 20),
  exercise_slug text not null references public.exercises (slug),
  sets          smallint not null check (sets between 1 and 10),
  rep_min       smallint not null check (rep_min between 1 and 50),
  rep_max       smallint not null check (rep_max between 1 and 50),
  rest_seconds  smallint not null check (rest_seconds between 15 and 600),
  check (rep_min <= rep_max),
  unique (session_id, position)
);
create index program_exercises_session_idx on public.program_exercises (session_id);

-- ============================================================================
-- RLS: owner-only, and children may only attach to parents the caller owns
-- ============================================================================
alter table public.workout_programs  enable row level security;
alter table public.program_sessions  enable row level security;
alter table public.program_exercises enable row level security;

-- workout_programs
create policy workout_programs_select on public.workout_programs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy workout_programs_insert on public.workout_programs
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.plans p where p.id = plan_id and p.user_id = (select auth.uid()))
  );
create policy workout_programs_update on public.workout_programs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.plans p where p.id = plan_id and p.user_id = (select auth.uid()))
  );
create policy workout_programs_delete on public.workout_programs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- program_sessions
create policy program_sessions_select on public.program_sessions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy program_sessions_insert on public.program_sessions
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workout_programs w where w.id = program_id and w.user_id = (select auth.uid()))
  );
create policy program_sessions_update on public.program_sessions
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.workout_programs w where w.id = program_id and w.user_id = (select auth.uid()))
  );
create policy program_sessions_delete on public.program_sessions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- program_exercises
create policy program_exercises_select on public.program_exercises
  for select to authenticated using ((select auth.uid()) = user_id);
create policy program_exercises_insert on public.program_exercises
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.program_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  );
create policy program_exercises_update on public.program_exercises
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.program_sessions s where s.id = session_id and s.user_id = (select auth.uid()))
  );
create policy program_exercises_delete on public.program_exercises
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ============================================================================
-- create_program: saves a generated program, its sessions and exercises atomically.
-- security invoker: runs with the caller's rights, so every insert goes through RLS.
-- p_program is the JSON produced by src/lib/training/buildProgram.ts.
-- ============================================================================
create function public.create_program(p_plan_id uuid, p_program jsonb)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_program_id uuid;
  v_session_id uuid;
  v_session    jsonb;
  v_exercise   jsonb;
  v_position   int;
begin
  insert into public.workout_programs (plan_id, split, deload_every_weeks, progression, cardio_plan)
  values (
    p_plan_id,
    p_program ->> 'split',
    (p_program ->> 'deloadEveryWeeks')::smallint,
    p_program -> 'progression',
    p_program -> 'cardio'
  )
  returning id into v_program_id;

  for v_session in select value from jsonb_array_elements(p_program -> 'sessions') loop
    insert into public.program_sessions (program_id, day_of_week, name, kind, session_type)
    values (
      v_program_id,
      (v_session ->> 'dayOfWeek')::smallint,
      v_session ->> 'name',
      v_session ->> 'kind',
      v_session ->> 'sessionType'
    )
    returning id into v_session_id;

    v_position := 0;
    for v_exercise in select value from jsonb_array_elements(v_session -> 'exercises') loop
      v_position := v_position + 1;
      insert into public.program_exercises (session_id, position, exercise_slug, sets, rep_min, rep_max, rest_seconds)
      values (
        v_session_id,
        v_position,
        v_exercise ->> 'slug',
        (v_exercise ->> 'sets')::smallint,
        (v_exercise ->> 'repMin')::smallint,
        (v_exercise ->> 'repMax')::smallint,
        (v_exercise ->> 'restSeconds')::smallint
      );
    end loop;
  end loop;

  return v_program_id;
end;
$$;

revoke execute on function public.create_program(uuid, jsonb) from public, anon;
grant execute on function public.create_program(uuid, jsonb) to authenticated;
