-- Phase 19, part 4: training focus on the plan. Changes only sets × reps × rest in the generated program
-- (src/lib/training/selectExercises.ts prescribe). Existing plans get 'muscle', which gives exactly the old numbers.
-- Column on an existing table: its RLS policies already cover it. Keep the values in sync with TRAINING_FOCUSES
-- (src/lib/training/focus.ts).

alter table public.plans
  add column training_focus text not null default 'muscle';

alter table public.plans
  add constraint plans_training_focus_check check (training_focus in ('muscle', 'strength', 'fat_loss', 'general'));
