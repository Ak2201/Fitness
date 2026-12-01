-- Phase 8: personal access tokens for iPhone Shortcuts (log weight, quick add, daily Health sync).
-- Only a SHA-256 hash of each token is stored; the token itself is shown once. Shortcut requests have
-- no sign-in session, so they write through the narrow functions below: each takes the token hash,
-- finds its owner (rate limited to 120 requests an hour), and writes only that owner's rows.
-- The app validates and computes everything before calling them; the functions re-check ranges.

create table public.access_tokens (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 40),
  token_hash     text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  prefix         text not null check (prefix ~ '^[A-Za-z0-9_-]{6}$'),
  -- The phone's time zone when the token was made, so "today" in a Shortcut means your today.
  timezone       text check (char_length(timezone) between 1 and 64),
  created_at     timestamptz not null default now(),
  last_used_at   timestamptz,
  window_started timestamptz,
  window_uses    integer not null default 0
);
create index access_tokens_user_idx on public.access_tokens (user_id);

alter table public.access_tokens enable row level security;
create policy access_tokens_select on public.access_tokens
  for select to authenticated using ((select auth.uid()) = user_id);
create policy access_tokens_insert on public.access_tokens
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy access_tokens_delete on public.access_tokens
  for delete to authenticated using ((select auth.uid()) = user_id);
-- No update policy: usage counters are only changed by private.token_user().
revoke update on public.access_tokens from anon, authenticated;

create schema if not exists private;

-- Owner of a token (or an error), counting the request against an hourly limit.
create function private.token_user(p_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_user uuid; v_uses integer;
begin
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid token' using errcode = '28000';
  end if;
  update public.access_tokens t
     set last_used_at = now(),
         window_uses = case when t.window_started is null or t.window_started < now() - interval '1 hour' then 1 else t.window_uses + 1 end,
         window_started = case when t.window_started is null or t.window_started < now() - interval '1 hour' then now() else t.window_started end
   where t.token_hash = p_hash
  returning t.user_id, t.window_uses into v_user, v_uses;
  if v_user is null then raise exception 'invalid token' using errcode = '28000'; end if;
  if v_uses > 120 then raise exception 'rate limited' using errcode = '53400'; end if;
  return v_user;
end $$;
revoke all on function private.token_user(text) from public, anon, authenticated;

create function private.check_shortcut_date(p_date date) returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_date is null or p_date < current_date - 730 or p_date > current_date + 1 then
    raise exception 'date out of range' using errcode = '22008';
  end if;
end $$;
revoke all on function private.check_shortcut_date(date) from public, anon, authenticated;

-- What the app needs before computing anything for this token's owner.
create function public.shortcut_context(p_token_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.token_user(p_token_hash);
begin
  return jsonb_build_object(
    'timezone', coalesce(
      (select t.timezone from public.access_tokens t where t.token_hash = p_token_hash),
      (select rs.timezone from public.reminder_settings rs where rs.user_id = v_user)
    )
  );
end $$;

-- "Log my weight": the day's weigh-in (replaces one already logged that day).
create function public.shortcut_log_weight(p_token_hash text, p_date date, p_weight_kg numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.token_user(p_token_hash);
begin
  perform private.check_shortcut_date(p_date);
  insert into public.body_metrics (user_id, measured_on, weight_kg, source)
  values (v_user, p_date, p_weight_kg, 'manual')
  on conflict (user_id, measured_on) do update set weight_kg = excluded.weight_kg, source = 'manual';
end $$;

-- "Quick add": one quick-add food entry. Totals are computed by the app (quantity 1).
create function public.shortcut_quick_add(
  p_token_hash text, p_date date, p_meal text, p_name text,
  p_kcal numeric, p_protein numeric, p_carbs numeric, p_fat numeric
) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.token_user(p_token_hash);
begin
  perform private.check_shortcut_date(p_date);
  insert into public.food_logs (user_id, logged_on, meal, name, source, source_id, quantity, unit, grams_per_unit,
                                unit_kcal, unit_protein, unit_carbs, unit_fat, calories, protein_g, carbs_g, fat_g)
  values (v_user, p_date, p_meal, p_name, 'quick_add', null, 1, 'serving', null,
          p_kcal, p_protein, p_carbs, p_fat, p_kcal, p_protein, p_carbs, p_fat);
end $$;

-- Daily Health sync: the day's active energy (replaced on each sync) and a weigh-in from Health
-- (never overwrites one you logged yourself that day).
create function public.shortcut_health_day(p_token_hash text, p_date date, p_active_kcal numeric, p_weight_kg numeric) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.token_user(p_token_hash); v_weighed boolean := false;
begin
  perform private.check_shortcut_date(p_date);
  if p_active_kcal is not null then
    insert into public.daily_energy (user_id, logged_on, source, active_kcal, updated_at)
    values (v_user, p_date, 'apple_health_import', p_active_kcal, now())
    on conflict (user_id, logged_on, source) do update set active_kcal = excluded.active_kcal, updated_at = now();
  end if;
  if p_weight_kg is not null then
    insert into public.body_metrics (user_id, measured_on, weight_kg, source)
    values (v_user, p_date, p_weight_kg, 'apple_health_import')
    on conflict (user_id, measured_on) do nothing;
    v_weighed := found;
  end if;
  return jsonb_build_object('energy', p_active_kcal is not null, 'weighIn', v_weighed);
end $$;

revoke all on function public.shortcut_context(text) from public;
revoke all on function public.shortcut_log_weight(text, date, numeric) from public;
revoke all on function public.shortcut_quick_add(text, date, text, text, numeric, numeric, numeric, numeric) from public;
revoke all on function public.shortcut_health_day(text, date, numeric, numeric) from public;
grant execute on function public.shortcut_context(text) to anon;
grant execute on function public.shortcut_log_weight(text, date, numeric) to anon;
grant execute on function public.shortcut_quick_add(text, date, text, text, numeric, numeric, numeric, numeric) to anon;
grant execute on function public.shortcut_health_day(text, date, numeric, numeric) to anon;
revoke execute on function public.shortcut_context(text) from authenticated;
revoke execute on function public.shortcut_log_weight(text, date, numeric) from authenticated;
revoke execute on function public.shortcut_quick_add(text, date, text, text, numeric, numeric, numeric, numeric) from authenticated;
revoke execute on function public.shortcut_health_day(text, date, numeric, numeric) from authenticated;
