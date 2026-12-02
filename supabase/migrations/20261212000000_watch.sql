-- Phase 12: Apple Watch app. A watch gets its own Supabase sign-in session, handed over with a pairing code:
-- on the phone you confirm your password, the browser opens a separate session for the watch, and the server
-- keeps that session's refresh token for 10 minutes, encrypted with the code (only the code's hash is stored).
-- Typing the code on the watch claims it once. From then on every watch request runs as you under RLS, like the
-- web app. Signing a watch out deletes its session, so its tokens stop working at once.

create table public.watch_devices (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 40),
  -- The Supabase auth session the watch uses (the JWT's session_id claim).
  session_id   uuid not null unique,
  created_at   timestamptz not null default now(),
  paired_at    timestamptz,
  last_seen_at timestamptz
);
create index watch_devices_user_idx on public.watch_devices (user_id);

alter table public.watch_devices enable row level security;
create policy watch_devices_select on public.watch_devices
  for select to authenticated using ((select auth.uid()) = user_id);
create policy watch_devices_insert on public.watch_devices
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy watch_devices_update on public.watch_devices
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
-- Deleting goes through watch_sign_out() so the session ends too.
revoke delete on public.watch_devices from anon, authenticated;
-- Only the name and "last seen" may change; the session stays the one it was paired with.
revoke update on public.watch_devices from anon, authenticated;
grant update (name, last_seen_at) on public.watch_devices to authenticated;

create table public.watch_pairings (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  device_id  uuid not null unique references public.watch_devices (id) on delete cascade,
  code_hash  text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  -- AES-256-GCM of the refresh token, key derived from the code (scrypt): useless without the code.
  payload    text not null check (char_length(payload) between 40 and 2000),
  expires_at timestamptz not null check (expires_at <= created_at + interval '15 minutes'),
  created_at timestamptz not null default now()
);
alter table public.watch_pairings enable row level security;
create policy watch_pairings_select on public.watch_pairings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy watch_pairings_insert on public.watch_pairings
  for insert to authenticated
  with check ((select auth.uid()) = user_id
              and exists (select 1 from public.watch_devices d where d.id = device_id and d.user_id = (select auth.uid())));
create policy watch_pairings_delete on public.watch_pairings
  for delete to authenticated using ((select auth.uid()) = user_id);
revoke update on public.watch_pairings from anon, authenticated;

create schema if not exists private;
-- Wrong-code guard: at most 10 tries per 10 minutes from one address (only a hash of the address is kept).
create table private.watch_pair_attempts (
  ip_hash        text primary key check (ip_hash ~ '^[0-9a-f]{64}$'),
  window_started timestamptz not null,
  uses           integer not null
);

-- The watch typing its code (no session yet, so this runs for anon). Single use: the row is removed as it's
-- read. Returns the encrypted payload for the server to decrypt with the code, or null for a wrong/expired code.
create function public.watch_claim_pairing(p_code_hash text, p_ip_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uses integer; v_device uuid; v_payload text;
begin
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid input' using errcode = '22023';
  end if;
  insert into private.watch_pair_attempts as a (ip_hash, window_started, uses) values (p_ip_hash, now(), 1)
  on conflict (ip_hash) do update set
    uses = case when a.window_started < now() - interval '10 minutes' then 1 else a.uses + 1 end,
    window_started = case when a.window_started < now() - interval '10 minutes' then now() else a.window_started end
  returning uses into v_uses;
  if v_uses > 10 then raise exception 'rate limited' using errcode = '53400'; end if;

  delete from public.watch_pairings p where p.expires_at < now();
  delete from public.watch_pairings p where p.code_hash = p_code_hash
  returning p.device_id, p.payload into v_device, v_payload;
  if v_device is null then return null; end if;
  update public.watch_devices d set paired_at = now(), last_seen_at = now() where d.id = v_device;
  return jsonb_build_object('deviceId', v_device, 'payload', v_payload);
end $$;
revoke all on function public.watch_claim_pairing(text, text) from public;
grant execute on function public.watch_claim_pairing(text, text) to anon, authenticated;

-- Signs a watch out: ends its auth session (its refresh token stops working) and forgets the device.
create function public.watch_sign_out(p_device_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_session uuid;
begin
  delete from public.watch_devices d where d.id = p_device_id and d.user_id = auth.uid()
  returning d.session_id into v_session;
  if v_session is null then return false; end if;
  delete from auth.sessions s where s.id = v_session and s.user_id = auth.uid();
  return true;
end $$;
revoke all on function public.watch_sign_out(uuid) from public, anon;
grant execute on function public.watch_sign_out(uuid) to authenticated;

-- A workout logged on the watch is also saved to Apple Health (as strength training), so the FitPlan Sync
-- Shortcut would send it back as an activity. Skip a strength workout that starts within 3 minutes of a gym
-- session already in the app, so it's never counted twice. (Otherwise unchanged from 20261210000000.)
create or replace function public.shortcut_health_sync(
  p_token_hash text, p_date date, p_active_kcal numeric, p_weight_kg numeric, p_steps integer, p_workouts jsonb
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.token_user(p_token_hash);
  v_weighed boolean := false;
  v_added int := 0;
  v_w jsonb;
  v_weight numeric;
  v_start timestamptz;
  v_minutes numeric;
begin
  perform private.check_shortcut_date(p_date);
  if p_workouts is not null and (jsonb_typeof(p_workouts) <> 'array' or jsonb_array_length(p_workouts) > 30) then
    raise exception 'too many workouts' using errcode = '23514';
  end if;

  if p_active_kcal is not null then
    insert into public.daily_energy (user_id, logged_on, source, active_kcal, steps, updated_at)
    values (v_user, p_date, 'apple_health_import', p_active_kcal, p_steps, now())
    on conflict (user_id, logged_on, source) do update
      set active_kcal = excluded.active_kcal, steps = coalesce(excluded.steps, public.daily_energy.steps), updated_at = now();
  end if;

  if p_weight_kg is not null then
    insert into public.body_metrics (user_id, measured_on, weight_kg, source)
    values (v_user, p_date, p_weight_kg, 'apple_health_import')
    on conflict (user_id, measured_on) do nothing;
    v_weighed := found;
  end if;

  if p_workouts is not null and jsonb_array_length(p_workouts) > 0 then
    select b.weight_kg into v_weight from public.body_metrics b where b.user_id = v_user order by b.measured_on desc limit 1;
    for v_w in select * from jsonb_array_elements(p_workouts) loop
      perform private.check_shortcut_date((v_w ->> 'performedOn')::date);
      v_start := (v_w ->> 'startedAt')::timestamptz;
      v_minutes := (v_w ->> 'durationMin')::numeric;
      -- Already there from the full Health export (different id scheme)? Same type starting within a minute → skip.
      continue when exists (
        select 1 from public.activity_logs a
        where a.user_id = v_user and a.source = 'apple_health_import' and a.type = v_w ->> 'type'
          and a.started_at between v_start - interval '1 minute' and v_start + interval '1 minute'
      );
      -- A gym session from the app (e.g. logged on the watch) at the same time → already counted.
      continue when v_w ->> 'type' = 'strength' and exists (
        select 1 from public.workout_logs wl
        where wl.user_id = v_user and wl.started_at between v_start - interval '3 minutes' and v_start + interval '3 minutes'
      );
      insert into public.activity_logs
        (user_id, performed_on, started_at, type, name, duration_min, calories, calories_estimated, met, source, external_id)
      values (
        v_user, (v_w ->> 'performedOn')::date, v_start, v_w ->> 'type', left(v_w ->> 'name', 60), v_minutes,
        coalesce(
          (v_w ->> 'calories')::numeric,
          -- Same formula as estimateActivityKcal: (MET − 1) × kg × hours; 70 kg if no weigh-in yet.
          round(greatest(0, (v_w ->> 'met')::numeric - 1) * coalesce(v_weight, 70) * v_minutes / 60)
        ),
        (v_w ->> 'calories') is null,
        (v_w ->> 'met')::numeric,
        'apple_health_import',
        v_w ->> 'externalId'
      )
      on conflict (user_id, external_id) do nothing;
      if found then v_added := v_added + 1; end if;
    end loop;
  end if;

  return jsonb_build_object('energy', p_active_kcal is not null, 'weighIn', v_weighed, 'workoutsAdded', v_added);
end $$;
