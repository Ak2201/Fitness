-- Phase 16: the remaining buildable extras (everything except social). One migration for every schema change so the
-- feature builders never collide. RLS to authenticated on (select auth.uid()), cascade on account delete.

-- 1. Rest-over push. While a rest timer runs with the switch on (workout_settings.restAlertPush), the app keeps one row
--    here with the time rest ends; pg_cron (every 10 s) sends due alerts to /api/cron/rest-alerts, which pushes a fixed
--    message with no health data. Skipping or finishing rest deletes the row. One pending alert per user.
create table public.rest_alerts (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  due_at     timestamptz not null check (due_at > created_at and due_at <= created_at + interval '15 minutes'),
  created_at timestamptz not null default now()
);
alter table public.rest_alerts enable row level security;
create policy rest_alerts_select on public.rest_alerts for select to authenticated using ((select auth.uid()) = user_id);
create policy rest_alerts_insert on public.rest_alerts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy rest_alerts_update on public.rest_alerts for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy rest_alerts_delete on public.rest_alerts for delete to authenticated using ((select auth.uid()) = user_id);

-- Due alerts with their phones' push subscriptions; claimed rows are deleted so each alert goes out once.
create function private.take_due_rest_alerts(p_now timestamptz) returns table (endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with due as (delete from public.rest_alerts r where r.due_at <= p_now returning r.user_id)
  select p.endpoint, p.p256dh, p.auth from due join public.push_subscriptions p on p.user_id = due.user_id;
end $$;

-- Called by pg_cron. Uses the same Vault secrets as the reminders ('reminders_url' → its /rest-alerts sibling, and
-- 'cron_secret'); without them it does nothing, so local and test databases never send anything.
create function private.dispatch_rest_alerts() returns void
language plpgsql security definer set search_path = '' as $$
declare v_url text; v_secret text; v_body jsonb;
begin
  select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'reminders_url';
  select s.decrypted_secret into v_secret from vault.decrypted_secrets s where s.name = 'cron_secret';
  if v_url is null or v_secret is null then return; end if;
  select coalesce(jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth)), '[]'::jsonb)
    into v_body from private.take_due_rest_alerts(now()) d;
  if jsonb_array_length(v_body) = 0 then return; end if;
  perform net.http_post(
    url := regexp_replace(v_url, '/reminders/?$', '/rest-alerts'),
    body := jsonb_build_object('alerts', v_body),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret),
    timeout_milliseconds := 5000
  );
end $$;
revoke all on function private.take_due_rest_alerts(timestamptz) from public, anon, authenticated;
revoke all on function private.dispatch_rest_alerts() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    perform cron.schedule('send-rest-alerts', '10 seconds', 'select private.dispatch_rest_alerts()');
  end if;
end $$;

-- 2. Workouts: where (gym/place tag), where they were logged, Apple Health save state, Strava upload.
alter table public.workout_logs
  add column place text check (char_length(btrim(place)) between 1 and 60),
  add column logged_from text not null default 'web' check (logged_from in ('web', 'watch', 'import')),
  add column health_saved_at timestamptz,
  add column strava_activity_id bigint;
create index workout_logs_place_idx on public.workout_logs (user_id, place) where place is not null;

-- Phone-logged workouts the "FitPlan Sync" Shortcut should save to Apple Health (finished in the last 3 days, not from
-- the watch, which saves its own, and not imported). The app shapes them; this only reads the token owner's rows.
create function public.shortcut_health_pending(p_token_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.token_user(p_token_hash);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'startedAt', w.started_at, 'finishedAt', w.finished_at)
                     order by w.finished_at)
    from public.workout_logs w
    where w.user_id = v_user and w.logged_from = 'web' and w.health_saved_at is null
      and w.started_at is not null and w.finished_at is not null and w.finished_at >= now() - interval '3 days'
  ), '[]'::jsonb);
end $$;

create function public.shortcut_health_mark_saved(p_token_hash text, p_ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.token_user(p_token_hash); n integer;
begin
  update public.workout_logs w set health_saved_at = now()
   where w.user_id = v_user and w.id = any (p_ids[1:50]) and w.health_saved_at is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.shortcut_health_pending(text) from public;
revoke all on function public.shortcut_health_mark_saved(text, uuid[]) from public;
grant execute on function public.shortcut_health_pending(text) to anon;
grant execute on function public.shortcut_health_mark_saved(text, uuid[]) to anon;

-- 3. Strava. Tokens are sealed by the server (STRAVA_TOKEN_SECRET) before they are stored, so the row never holds a
--    usable token. Not exported (secrets). Disconnecting deletes the row.
create table public.strava_connections (
  user_id      uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  athlete_id   bigint not null,
  token_blob   text not null check (char_length(token_blob) between 20 and 4000),
  expires_at   timestamptz not null,
  scope        text not null check (char_length(scope) <= 200),
  auto_upload  boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table public.strava_connections enable row level security;
create policy strava_connections_select on public.strava_connections for select to authenticated using ((select auth.uid()) = user_id);
create policy strava_connections_insert on public.strava_connections for insert to authenticated with check ((select auth.uid()) = user_id);
create policy strava_connections_update on public.strava_connections for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy strava_connections_delete on public.strava_connections for delete to authenticated using ((select auth.uid()) = user_id);

-- 4. Read API on personal tokens: only tokens created with "Can read my data" may read; existing tokens stay write-only.
alter table public.access_tokens add column can_read boolean not null default false;

create function public.api_read(p_token_hash text, p_kind text, p_from date, p_to date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := private.token_user(p_token_hash);
begin
  if not exists (select 1 from public.access_tokens t where t.token_hash = p_token_hash and t.can_read) then
    raise exception 'token cannot read' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'range must be 1 to 366 days' using errcode = '22023';
  end if;
  if p_kind = 'workouts' then
    return coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', w.id, 'name', w.name, 'date', w.performed_on, 'startedAt', w.started_at, 'finishedAt', w.finished_at,
        'place', w.place,
        'sets', coalesce((select jsonb_agg(jsonb_build_object(
                  'exercise', s.exercise_slug, 'position', s.position, 'set', s.set_number, 'type', s.set_type,
                  'weightKg', s.weight_kg, 'reps', s.reps, 'rpe', s.rpe, 'seconds', s.duration_seconds, 'metres', s.distance_m)
                  order by s.position, s.set_number)
                from public.workout_sets s where s.workout_log_id = w.id), '[]'::jsonb)
      ) order by w.performed_on, w.started_at)
      from public.workout_logs w
      where w.user_id = v_user and w.finished_at is not null and w.performed_on between p_from and p_to
    ), '[]'::jsonb);
  elsif p_kind = 'body_weight' then
    return coalesce((
      select jsonb_agg(jsonb_build_object('date', b.measured_on, 'weightKg', b.weight_kg, 'bodyFatPct', b.body_fat_pct) order by b.measured_on)
      from public.body_metrics b where b.user_id = v_user and b.measured_on between p_from and p_to
    ), '[]'::jsonb);
  elsif p_kind = 'nutrition' then
    return coalesce((
      select jsonb_agg(jsonb_build_object('date', d.logged_on, 'kcal', d.kcal, 'proteinG', d.p, 'carbsG', d.c, 'fatG', d.f) order by d.logged_on)
      from (select f.logged_on, round(sum(f.calories)) kcal, round(sum(f.protein_g), 1) p, round(sum(f.carbs_g), 1) c, round(sum(f.fat_g), 1) f
            from public.food_logs f where f.user_id = v_user and f.logged_on between p_from and p_to group by f.logged_on) d
    ), '[]'::jsonb);
  elsif p_kind = 'activity' then
    return coalesce((
      select jsonb_agg(jsonb_build_object('date', a.performed_on, 'type', a.type, 'name', a.name, 'minutes', a.duration_min,
                                          'kcal', a.calories, 'estimated', a.calories_estimated, 'source', a.source) order by a.performed_on)
      from public.activity_logs a where a.user_id = v_user and a.performed_on between p_from and p_to
    ), '[]'::jsonb);
  end if;
  raise exception 'unknown kind' using errcode = '22023';
end $$;
revoke all on function public.api_read(text, text, date, date) from public;
grant execute on function public.api_read(text, text, date, date) to anon;

-- 5. A picture on your own exercises (library exercises use the app's built-in animated demos). Files live in the
--    private progress-photos bucket under '<user id>/exercises/', covered by its owner-folder policies.
alter table public.exercises
  add column image_path text check (image_path ~ '^[0-9a-f-]{36}/exercises/[A-Za-z0-9._-]{1,120}$'),
  add constraint exercises_image_custom_only check (image_path is null or (user_id is not null and split_part(image_path, '/', 1) = user_id::text));
