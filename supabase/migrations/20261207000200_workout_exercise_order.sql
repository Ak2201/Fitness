-- Phase 7: reordering swaps positions in two updates, so positions don't need to be unique.
alter table public.workout_exercises drop constraint workout_exercises_workout_log_id_position_key;
create index workout_exercises_log_position_idx on public.workout_exercises (workout_log_id, position);
