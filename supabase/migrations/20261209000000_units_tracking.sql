-- Phase 9 stage 1: display units (kg/lb, km/mi) and exercise tracking types.
-- Storage never changes unit: weights stay kilograms and distances metres.

-- ============================================================================
-- profiles: the units workout screens show and accept
-- ============================================================================
alter table public.profiles
  add column weight_unit   text not null default 'kg' check (weight_unit in ('kg', 'lb')),
  add column distance_unit text not null default 'km' check (distance_unit in ('km', 'mi'));

-- ============================================================================
-- exercises: how each exercise is measured (keep in sync with TRACKING_TYPES in src/lib/workouts/tracking.ts)
-- ============================================================================
alter table public.exercises
  add column tracking_type text not null default 'weight_reps' check (tracking_type in (
    'weight_reps', 'bodyweight_reps', 'weighted_bodyweight', 'assisted_bodyweight',
    'duration', 'distance_duration', 'weight_distance'
  ));

-- ============================================================================
-- workout_sets: weight and reps only where the type uses them; time and distance for the others.
-- For assisted exercises weight_kg is the assistance; for weighted bodyweight it's the added weight.
-- ============================================================================
alter table public.workout_sets
  alter column weight_kg drop not null,
  alter column reps drop not null,
  add column duration_seconds        int check (duration_seconds between 0 and 86400),
  add column distance_m              numeric(9, 2) check (distance_m between 0 and 1000000),
  add column target_duration_seconds int check (target_duration_seconds between 0 and 86400),
  add column target_distance_m       numeric(9, 2) check (target_distance_m between 0 and 1000000),
  add constraint workout_sets_has_measure check (reps is not null or duration_seconds is not null or distance_m is not null);

-- A set must carry the values its exercise's tracking type needs. Checked when a set is written (or its
-- values change), so rows logged before an exercise's type was set stay valid.
create function private.check_workout_set_values() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  if tg_op = 'UPDATE'
     and (new.exercise_slug, new.weight_kg, new.reps, new.duration_seconds, new.distance_m)
         is not distinct from (old.exercise_slug, old.weight_kg, old.reps, old.duration_seconds, old.distance_m) then
    return new;
  end if;
  select e.tracking_type into t from public.exercises e where e.slug = new.exercise_slug;
  if t is null then
    return new; -- the foreign key reports unknown exercises
  end if;
  if (t in ('weight_reps', 'weighted_bodyweight', 'assisted_bodyweight', 'weight_distance') and new.weight_kg is null)
     or (t in ('weight_reps', 'bodyweight_reps', 'weighted_bodyweight', 'assisted_bodyweight') and new.reps is null)
     or (t = 'duration' and new.duration_seconds is null)
     or (t = 'weight_distance' and new.distance_m is null)
     or (t = 'distance_duration' and new.distance_m is null and new.duration_seconds is null) then
    raise exception 'set values do not match the exercise tracking type (%)', t using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.check_workout_set_values() from public, anon, authenticated;

create trigger workout_sets_check_values
  before insert or update on public.workout_sets
  for each row execute function private.check_workout_set_values();
