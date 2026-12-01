-- Phase 9 stage 3: finished workouts can be edited (title, notes, date, times, sets) but never reopened.
-- Reopening one could also clash with the one-open-workout-per-user index, so it's refused here.
create function private.keep_workout_finished() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if old.finished_at is not null and new.finished_at is null then
    raise exception 'a finished workout stays finished' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.keep_workout_finished() from public, anon, authenticated;

create trigger workout_logs_keep_finished
  before update of finished_at on public.workout_logs
  for each row execute function private.keep_workout_finished();
