-- Phase 15: Hevy-parity features (docs/design/hevy-gap.md tiers 1–2), one migration for every schema change so the
-- feature builders never collide. Everything follows the project rules: RLS to authenticated on (select auth.uid()),
-- cascade on account delete, isolation tests in tests/integration, export entries for user tables.

-- 1. Workout settings (default rest, sound, vibration, RPE column, keep screen on, first day of week, where
--    "previous" comes from, your plates and bars, warm-up steps). Shape and defaults: src/lib/workouts/settings.ts
--    (zod-validated on every write; unknown keys dropped there). Kept small and an object here.
alter table public.profiles
  add column workout_settings jsonb not null default '{}'::jsonb
    check (jsonb_typeof(workout_settings) = 'object' and pg_column_size(workout_settings) < 8192),
  -- Body measurements in cm or inches (storage stays cm).
  add column length_unit text not null default 'cm' check (length_unit in ('cm', 'in'));

-- 2. A separate rest after warm-up sets (null = use the normal rest).
alter table public.workout_exercises
  add column warmup_rest_seconds smallint check (warmup_rest_seconds between 0 and 600);
alter table public.exercise_prefs
  add column warmup_rest_seconds smallint check (warmup_rest_seconds between 0 and 600);

-- 3. Custom exercises can be archived (hidden from pickers) instead of deleted, because deleting one would cascade
--    to its logged sets. Library rows (user_id null) are never archived.
alter table public.exercises
  add column archived_at timestamptz,
  add constraint exercises_archive_custom_only check (archived_at is null or user_id is not null);

-- 4. More measurement sites.
alter table public.body_measurements
  add column shoulders_cm numeric(5, 1) check (shoulders_cm between 50 and 200),
  add column forearm_cm   numeric(5, 1) check (forearm_cm between 10 and 70),
  add column calf_cm      numeric(5, 1) check (calf_cm between 15 and 80),
  drop constraint body_measurements_check,
  add constraint body_measurements_check
    check (num_nonnulls(waist_cm, chest_cm, hips_cm, arm_cm, thigh_cm, neck_cm, shoulders_cm, forearm_cm, calf_cm) > 0);

-- 5. Workouts imported from another app's CSV carry a batch id, so an import can be undone in one go.
alter table public.workout_logs
  add column import_batch uuid;
create index workout_logs_import_batch_idx on public.workout_logs (user_id, import_batch) where import_batch is not null;

-- 6. Photos on a workout. Files live in the private progress-photos bucket under '<user id>/workouts/', which its
--    existing owner-folder policies already cover; this table records them.
create table public.workout_photos (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_log_id uuid not null references public.workout_logs (id) on delete cascade,
  storage_path   text not null unique check (storage_path ~ '^[0-9a-f-]{36}/workouts/[A-Za-z0-9._-]{1,120}$'),
  width          integer check (width between 1 and 10000),
  height         integer check (height between 1 and 10000),
  created_at     timestamptz not null default now()
);
create index workout_photos_workout_idx on public.workout_photos (workout_log_id);
alter table public.workout_photos enable row level security;
create policy workout_photos_select on public.workout_photos
  for select to authenticated using ((select auth.uid()) = user_id);
create policy workout_photos_insert on public.workout_photos
  for insert to authenticated
  with check ((select auth.uid()) = user_id
              and split_part(storage_path, '/', 1) = (select auth.uid())::text
              and exists (select 1 from public.workout_logs w where w.id = workout_log_id and w.user_id = (select auth.uid())));
create policy workout_photos_delete on public.workout_photos
  for delete to authenticated using ((select auth.uid()) = user_id);

-- 7. Share a routine by link: the owner makes a link (only the token's SHA-256 hash is stored); anyone with the link
--    can read that routine's name, notes and exercises through shared_routine() (nothing else about the owner), and
--    copy it into their own routines. Revoking deletes the row.
create table public.routine_shares (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  routine_id uuid not null references public.routines (id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index routine_shares_routine_idx on public.routine_shares (routine_id);
alter table public.routine_shares enable row level security;
create policy routine_shares_select on public.routine_shares
  for select to authenticated using ((select auth.uid()) = user_id);
create policy routine_shares_insert on public.routine_shares
  for insert to authenticated
  with check ((select auth.uid()) = user_id
              and exists (select 1 from public.routines r where r.id = routine_id and r.user_id = (select auth.uid())));
create policy routine_shares_delete on public.routine_shares
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke update on public.routine_shares from anon, authenticated;

create function public.shared_routine(p_token_hash text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_routine uuid;
begin
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then return null; end if;
  select s.routine_id into v_routine from public.routine_shares s where s.token_hash = p_token_hash;
  if v_routine is null then return null; end if;
  return (
    select jsonb_build_object(
      'name', r.name,
      'notes', r.notes,
      'exercises', coalesce((
        select jsonb_agg(jsonb_build_object(
          'exerciseSlug', e.exercise_slug,
          'exerciseName', x.name,
          'isCustom', x.user_id is not null,
          'position', e.position,
          'supersetGroup', e.superset_group,
          'restSeconds', e.rest_seconds,
          'notes', e.notes,
          'sets', e.sets
        ) order by e.position)
        from public.routine_exercises e join public.exercises x on x.slug = e.exercise_slug
        where e.routine_id = r.id
      ), '[]'::jsonb)
    )
    from public.routines r where r.id = v_routine
  );
end $$;
revoke all on function public.shared_routine(text) from public;
grant execute on function public.shared_routine(text) to anon, authenticated;
