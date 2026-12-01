-- Phase 8: reminders by web push (log meals, weigh in, gym day).
-- pg_cron runs private.dispatch_reminders() every 15 minutes. It works out which reminders are due
-- (in each user's own time zone, skipping ones already done today), records them so none is sent
-- twice, and POSTs them to the app's /api/cron/reminders with a shared secret from Vault. The app
-- sends the push messages; their text never contains health data.

-- ── Who gets pushes: one row per browser/phone ─────────────────────────────────────────────
create table public.push_subscriptions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint   text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh     text not null check (char_length(p256dh) between 20 and 200),
  auth       text not null check (char_length(auth) between 10 and 100),
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
create policy push_subscriptions_select on public.push_subscriptions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy push_subscriptions_insert on public.push_subscriptions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy push_subscriptions_update on public.push_subscriptions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy push_subscriptions_delete on public.push_subscriptions
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ── When: times in the user's own time zone (null = off) ───────────────────────────────────
create table public.reminder_settings (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  timezone    text not null check (char_length(timezone) between 1 and 64),
  breakfast_at time check (breakfast_at between '04:00' and '23:00'),
  lunch_at     time check (lunch_at between '04:00' and '23:00'),
  dinner_at    time check (dinner_at between '04:00' and '23:00'),
  weigh_in_at  time check (weigh_in_at between '04:00' and '23:00'),
  gym_at       time check (gym_at between '04:00' and '23:00'),
  updated_at  timestamptz not null default now()
);
create trigger reminder_settings_set_updated_at
  before update on public.reminder_settings
  for each row execute function public.set_updated_at();
alter table public.reminder_settings enable row level security;
create policy reminder_settings_select on public.reminder_settings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy reminder_settings_insert on public.reminder_settings
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy reminder_settings_update on public.reminder_settings
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy reminder_settings_delete on public.reminder_settings
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ── What was sent (so each reminder goes out at most once a day). Written only by the job. ──
create table public.reminder_log (
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('breakfast', 'lunch', 'dinner', 'weigh_in', 'gym')),
  local_date date not null,
  sent_at    timestamptz not null default now(),
  primary key (user_id, kind, local_date)
);
alter table public.reminder_log enable row level security;
create policy reminder_log_select on public.reminder_log
  for select to authenticated using ((select auth.uid()) = user_id);
revoke insert, update, delete on public.reminder_log from anon, authenticated;

-- ── Job internals live in a schema the API doesn't expose ─────────────────────────────────
create schema if not exists private;
revoke all on schema private from public;

create function private.cron_secret_matches(p_secret text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v_secret text;
begin
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'cron_secret';
  return v_secret is not null and length(v_secret) >= 32 and p_secret = v_secret;
end $$;

-- Due reminders at p_now: inside the 30 minutes after the chosen time, not sent yet today,
-- and not already done (food logged for that meal, weighed in, or trained / not a gym day).
create function private.due_reminders(p_now timestamptz default now())
returns table (user_id uuid, kind text, endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with s as (
    select rs.*, (p_now at time zone rs.timezone) as local_ts
    from public.reminder_settings rs
    join pg_catalog.pg_timezone_names tz on tz.name = rs.timezone
    where exists (select 1 from public.push_subscriptions ps where ps.user_id = rs.user_id)
  ),
  k as (
    select s.user_id, x.kind, s.local_ts::date as local_date, extract(isodow from s.local_ts)::smallint as dow
    from s
    cross join lateral (values
      ('breakfast', s.breakfast_at), ('lunch', s.lunch_at), ('dinner', s.dinner_at),
      ('weigh_in', s.weigh_in_at), ('gym', s.gym_at)
    ) as x(kind, at)
    where x.at is not null and s.local_ts::time >= x.at and s.local_ts::time < x.at + interval '30 minutes'
  ),
  due as (
    select k.* from k
    where not exists (
        select 1 from public.reminder_log l where l.user_id = k.user_id and l.kind = k.kind and l.local_date = k.local_date)
      and case k.kind
        when 'weigh_in' then not exists (
          select 1 from public.body_metrics b where b.user_id = k.user_id and b.measured_on = k.local_date)
        when 'gym' then exists (
            select 1 from public.training_schedule t where t.user_id = k.user_id and k.dow = any (t.gym_days))
          and not exists (
            select 1 from public.workout_logs w where w.user_id = k.user_id and w.performed_on = k.local_date)
        else not exists (
          select 1 from public.food_logs f where f.user_id = k.user_id and f.logged_on = k.local_date and f.meal = k.kind)
      end
  ),
  logged as (
    insert into public.reminder_log (user_id, kind, local_date)
    select d.user_id, d.kind, d.local_date from due d
    on conflict do nothing
    returning reminder_log.user_id, reminder_log.kind
  )
  select l.user_id, l.kind, p.endpoint, p.p256dh, p.auth
  from logged l join public.push_subscriptions p on p.user_id = l.user_id;
end $$;

-- Called by pg_cron. Needs Vault secrets 'reminders_url' and 'cron_secret' (set at deploy); without
-- them it does nothing, so local and test databases never send anything.
create function private.dispatch_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text; v_body jsonb;
begin
  select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'reminders_url';
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'cron_secret';
  if v_url is null or v_secret is null then return; end if;
  select coalesce(jsonb_agg(jsonb_build_object('kind', d.kind, 'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth)), '[]'::jsonb)
    into v_body from private.due_reminders(now()) d;
  if jsonb_array_length(v_body) = 0 then return; end if;
  perform net.http_post(
    url := v_url,
    body := jsonb_build_object('reminders', v_body),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 10000
  );
end $$;

revoke all on all functions in schema private from public, anon, authenticated;

-- The app reports phones that no longer accept pushes (expired/unsubscribed); guarded by the secret.
create function public.forget_push_subscriptions(p_secret text, p_endpoints text[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not private.cron_secret_matches(p_secret) then raise exception 'not allowed' using errcode = '42501'; end if;
  delete from public.push_subscriptions where endpoint = any (p_endpoints[1:1000]);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.forget_push_subscriptions(text, text[]) from public, authenticated;
grant execute on function public.forget_push_subscriptions(text, text[]) to anon;

-- Signing in on a phone that someone else used: the same browser endpoint moves to the new user.
create function public.claim_push_subscription(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
  values (v_user, p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
end $$;
revoke all on function public.claim_push_subscription(text, text, text) from public, anon;
grant execute on function public.claim_push_subscription(text, text, text) to authenticated;

-- ── Schedule (only where pg_cron and pg_net exist: Supabase, not the embedded test database) ──
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('send-reminders', '*/15 * * * *', 'select private.dispatch_reminders()');
  end if;
end $$;
