-- Phase 9 stage 2: the user's own routines (saved workout templates), grouped in folders.
-- A routine holds an ordered list of exercises; each exercise holds its sets (type plus optional target
-- values or a rep range), rest time, superset group and a note. Starting a routine copies it into a new
-- workout, so later routine edits never rewrite logged workouts.

-- ============================================================================
-- routine_folders
-- ============================================================================
create table public.routine_folders (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 40),
  position   smallint not null default 0 check (position between 0 and 999),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index routine_folders_user_idx on public.routine_folders (user_id, position);
create trigger routine_folders_set_updated_at before update on public.routine_folders
  for each row execute function public.set_updated_at();

-- ============================================================================
-- routines (folder_id null = not in a folder)
-- ============================================================================
create table public.routines (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  folder_id  uuid references public.routine_folders (id) on delete set null,
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  notes      text check (char_length(notes) <= 500),
  position   smallint not null default 0 check (position between 0 and 999),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index routines_user_idx on public.routines (user_id, folder_id, position);
create index routines_folder_idx on public.routines (folder_id) where folder_id is not null;
create trigger routines_set_updated_at before update on public.routines
  for each row execute function public.set_updated_at();

-- ============================================================================
-- routine_exercises. sets: [{ "type": "warmup|normal|drop|failure", "weightKg"?, "reps"?, "repMin"?,
-- "repMax"?, "durationSeconds"?, "distanceM"? }] (shape checked by the app; kg and metres).
-- ============================================================================
create table public.routine_exercises (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  routine_id     uuid not null references public.routines (id) on delete cascade,
  position       smallint not null check (position between 1 and 30),
  exercise_slug  text not null references public.exercises (slug),
  superset_group smallint check (superset_group between 1 and 15),
  rest_seconds   smallint not null default 90 check (rest_seconds between 0 and 600),
  notes          text check (char_length(notes) <= 300),
  sets           jsonb not null check (jsonb_typeof(sets) = 'array' and jsonb_array_length(sets) between 1 and 20),
  unique (routine_id, exercise_slug)
);
create index routine_exercises_routine_idx on public.routine_exercises (routine_id, position);

-- ============================================================================
-- workout_logs: the routine a workout was started from (kept as history if the routine is deleted)
-- ============================================================================
alter table public.workout_logs
  add column routine_id uuid references public.routines (id) on delete set null;
create index workout_logs_routine_idx on public.workout_logs (routine_id) where routine_id is not null;

-- ============================================================================
-- RLS: owner-only; children may only point at the caller's own parents
-- ============================================================================
alter table public.routine_folders enable row level security;
alter table public.routines enable row level security;
alter table public.routine_exercises enable row level security;

create policy routine_folders_select on public.routine_folders
  for select to authenticated using ((select auth.uid()) = user_id);
create policy routine_folders_insert on public.routine_folders
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy routine_folders_update on public.routine_folders
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy routine_folders_delete on public.routine_folders
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy routines_select on public.routines
  for select to authenticated using ((select auth.uid()) = user_id);
create policy routines_insert on public.routines
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and (folder_id is null or exists (
      select 1 from public.routine_folders f where f.id = folder_id and f.user_id = (select auth.uid())
    ))
  );
create policy routines_update on public.routines
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (folder_id is null or exists (
      select 1 from public.routine_folders f where f.id = folder_id and f.user_id = (select auth.uid())
    ))
  );
create policy routines_delete on public.routines
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy routine_exercises_select on public.routine_exercises
  for select to authenticated using ((select auth.uid()) = user_id);
create policy routine_exercises_insert on public.routine_exercises
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.routines r where r.id = routine_id and r.user_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.slug = exercise_slug)
  );
create policy routine_exercises_update on public.routine_exercises
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.routines r where r.id = routine_id and r.user_id = (select auth.uid()))
    and exists (select 1 from public.exercises e where e.slug = exercise_slug)
  );
create policy routine_exercises_delete on public.routine_exercises
  for delete to authenticated using ((select auth.uid()) = user_id);

-- workout_logs may only reference the caller's own program session and routine.
drop policy workout_logs_insert on public.workout_logs;
drop policy workout_logs_update on public.workout_logs;
create policy workout_logs_insert on public.workout_logs
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and (session_id is null or exists (
      select 1 from public.program_sessions s where s.id = session_id and s.user_id = (select auth.uid())
    ))
    and (routine_id is null or exists (
      select 1 from public.routines r where r.id = routine_id and r.user_id = (select auth.uid())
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
    and (routine_id is null or exists (
      select 1 from public.routines r where r.id = routine_id and r.user_id = (select auth.uid())
    ))
  );

grant select, insert, update, delete on public.routine_folders, public.routines, public.routine_exercises to authenticated;

-- ============================================================================
-- save_routine: creates or replaces a routine and its exercise list in one transaction (security
-- invoker, so every statement runs under the caller's RLS). p_exercises is the app-validated list:
-- [{ "exercise_slug", "superset_group", "rest_seconds", "notes", "sets" }], in order.
-- ============================================================================
create function public.save_routine(
  p_id uuid,
  p_name text,
  p_notes text,
  p_folder_id uuid,
  p_exercises jsonb
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  rid uuid := p_id;
begin
  if jsonb_typeof(p_exercises) <> 'array' or jsonb_array_length(p_exercises) not between 1 and 30 then
    raise exception 'a routine needs 1 to 30 exercises' using errcode = '23514';
  end if;
  if rid is null then
    insert into public.routines (name, notes, folder_id, position)
    values (
      p_name, p_notes, p_folder_id,
      (select coalesce(max(r.position) + 1, 0) from public.routines r
        where r.user_id = (select auth.uid()) and r.folder_id is not distinct from p_folder_id)
    )
    returning id into rid;
  else
    update public.routines set name = p_name, notes = p_notes, folder_id = p_folder_id where id = rid;
    if not found then
      raise exception 'routine not found' using errcode = 'P0002';
    end if;
    delete from public.routine_exercises where routine_id = rid;
  end if;
  insert into public.routine_exercises (routine_id, position, exercise_slug, superset_group, rest_seconds, notes, sets)
  select rid, e.ord::smallint, e.value ->> 'exercise_slug', (e.value ->> 'superset_group')::smallint,
         coalesce((e.value ->> 'rest_seconds')::smallint, 90), nullif(e.value ->> 'notes', ''), e.value -> 'sets'
  from jsonb_array_elements(p_exercises) with ordinality as e(value, ord);
  return rid;
end $$;
revoke all on function public.save_routine(uuid, text, text, uuid, jsonb) from public, anon;
grant execute on function public.save_routine(uuid, text, text, uuid, jsonb) to authenticated;
