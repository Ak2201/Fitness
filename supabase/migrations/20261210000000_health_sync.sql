-- Automatic Apple Health / Apple Watch sync from the "FitPlan Sync" iPhone Shortcut:
-- daily steps next to active energy, and the day's Watch workouts (deduplicated).

alter table public.daily_energy
  add column steps integer check (steps between 0 and 200000);

-- Same token rules as shortcut_health_day (rate limit, date window), plus steps and workouts.
-- p_workouts: [{externalId, performedOn, startedAt, type, name, durationMin, calories|null, met}], built in TypeScript.
create function public.shortcut_health_sync(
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

revoke all on function public.shortcut_health_sync(text, date, numeric, numeric, integer, jsonb) from public;
grant execute on function public.shortcut_health_sync(text, date, numeric, numeric, integer, jsonb) to anon;
revoke execute on function public.shortcut_health_sync(text, date, numeric, numeric, integer, jsonb) from authenticated;
