-- Phase 8: saved meals ("My breakfast"). Items are built by the server from logged food rows
-- (per-unit nutrition snapshot + amount); logging a saved meal recomputes totals on the server.

create table public.saved_meals (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 60),
  items        jsonb not null check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) between 1 and 40),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
create unique index saved_meals_user_name_idx on public.saved_meals (user_id, lower(name));
create index saved_meals_user_used_idx on public.saved_meals (user_id, last_used_at desc nulls last);

alter table public.saved_meals enable row level security;

create policy saved_meals_select on public.saved_meals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy saved_meals_insert on public.saved_meals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy saved_meals_update on public.saved_meals
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy saved_meals_delete on public.saved_meals
  for delete to authenticated using ((select auth.uid()) = user_id);
