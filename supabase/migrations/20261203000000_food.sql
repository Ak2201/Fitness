-- Phase 3: food log and the user's own foods ("My foods").

-- ============================================================================
-- custom_foods: foods the user defines once (e.g. "Roti, 1 piece = 120 kcal")
-- ============================================================================
create table public.custom_foods (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name              text not null check (char_length(name) between 1 and 80),
  serving_label     text not null check (char_length(serving_label) between 1 and 40),
  grams_per_serving numeric(6, 1) check (grams_per_serving > 0 and grams_per_serving <= 2000),
  kcal              numeric(6, 1) not null check (kcal between 0 and 3000),
  protein_g         numeric(5, 1) not null check (protein_g between 0 and 300),
  carbs_g           numeric(5, 1) not null check (carbs_g between 0 and 300),
  fat_g             numeric(5, 1) not null check (fat_g between 0 and 300),
  created_at        timestamptz not null default now()
);
create unique index custom_foods_user_name_idx on public.custom_foods (user_id, lower(name));

-- ============================================================================
-- food_logs: one row per item eaten. Nutrition is copied in at logging time
-- (per unit, plus totals) so later changes to a food never rewrite history.
-- ============================================================================
create table public.food_logs (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  logged_on      date not null,
  meal           text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),

  -- what it was
  name           text not null check (char_length(name) between 1 and 120),
  brand          text check (char_length(brand) <= 120),
  note           text check (char_length(note) <= 40),
  source         text not null check (source in ('usda', 'off', 'custom', 'quick_add')),
  source_id      text check (char_length(source_id) <= 64),
  source_url     text check (source_url ~ '^https://(fdc\.nal\.usda\.gov|world\.openfoodfacts\.org)/'),
  check ((source = 'quick_add') = (source_id is null)),

  -- how much
  quantity       numeric(7, 2) not null check (quantity > 0 and quantity <= 5000),
  unit           text not null check (char_length(unit) between 1 and 60),
  grams_per_unit numeric(7, 2) check (grams_per_unit > 0 and grams_per_unit <= 5000),

  -- snapshot: nutrition for ONE unit at the time of logging
  unit_kcal      numeric(10, 4) not null check (unit_kcal >= 0),
  unit_protein   numeric(10, 4) not null check (unit_protein >= 0),
  unit_carbs     numeric(10, 4) not null check (unit_carbs >= 0),
  unit_fat       numeric(10, 4) not null check (unit_fat >= 0),

  -- totals = unit values × quantity (computed by the server)
  calories       numeric(7, 1) not null check (calories between 0 and 10000),
  protein_g      numeric(6, 1) not null check (protein_g >= 0),
  carbs_g        numeric(6, 1) not null check (carbs_g >= 0),
  fat_g          numeric(6, 1) not null check (fat_g >= 0),

  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index food_logs_user_day_idx on public.food_logs (user_id, logged_on);
create index food_logs_user_recent_idx on public.food_logs (user_id, created_at desc);

create trigger food_logs_set_updated_at
  before update on public.food_logs
  for each row execute function public.set_updated_at();

-- ============================================================================
-- RLS: owner-only
-- ============================================================================
alter table public.custom_foods enable row level security;
alter table public.food_logs    enable row level security;

create policy custom_foods_select on public.custom_foods
  for select to authenticated using ((select auth.uid()) = user_id);
create policy custom_foods_insert on public.custom_foods
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy custom_foods_update on public.custom_foods
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy custom_foods_delete on public.custom_foods
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy food_logs_select on public.food_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy food_logs_insert on public.food_logs
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy food_logs_update on public.food_logs
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy food_logs_delete on public.food_logs
  for delete to authenticated using ((select auth.uid()) = user_id);
