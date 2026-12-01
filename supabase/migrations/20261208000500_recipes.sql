-- Phase 8: recipes. Ingredients (each with its per-unit nutrition snapshot and amount) are stored as
-- JSON; nutrition per serving is always computed by the app. Logging a recipe writes a food_logs row
-- with source 'recipe' that snapshots the per-serving nutrition at that moment.

create table public.recipes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  servings    numeric(5, 2) not null check (servings > 0 and servings <= 100),
  ingredients jsonb not null check (jsonb_typeof(ingredients) = 'array' and jsonb_array_length(ingredients) between 1 and 60),
  notes       text check (char_length(notes) <= 2000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index recipes_user_name_idx on public.recipes (user_id, lower(name));
create trigger recipes_set_updated_at before update on public.recipes for each row execute function public.set_updated_at();

alter table public.recipes enable row level security;
create policy recipes_select on public.recipes for select to authenticated using ((select auth.uid()) = user_id);
create policy recipes_insert on public.recipes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy recipes_update on public.recipes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy recipes_delete on public.recipes for delete to authenticated using ((select auth.uid()) = user_id);

alter table public.food_logs drop constraint food_logs_source_check;
alter table public.food_logs add constraint food_logs_source_check check (source in ('usda', 'off', 'custom', 'quick_add', 'recipe'));
