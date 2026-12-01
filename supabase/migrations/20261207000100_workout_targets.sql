-- Phase 7: targets for each exercise, decided on the server when a workout starts (values at time of logging).
alter table public.workout_exercises
  add column targets       jsonb not null default '[]' check (jsonb_typeof(targets) = 'array'),
  add column target_reason text check (char_length(target_reason) <= 30),
  add column target_note   text check (char_length(target_note) <= 300);
