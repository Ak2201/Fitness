-- Phase 17 (gap 1a): the Health save Shortcut's GET used a 70 kg default for the energy estimate. Each pending row now also
-- carries the user's latest weigh-in (`weightKg`, null when there is none), so the estimate uses the user's own weight.
-- Kept as an array of rows (not an object) so the app and the database can be deployed in either order.
-- Same signature, so `create or replace` keeps the grants; they are restated anyway (token-only: anon, never authenticated).
create or replace function public.shortcut_health_pending(p_token_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := private.token_user(p_token_hash);
  v_weight numeric;
begin
  select b.weight_kg into v_weight
    from public.body_metrics b
   where b.user_id = v_user
   order by b.measured_on desc, b.created_at desc
   limit 1;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name, 'startedAt', w.started_at, 'finishedAt', w.finished_at, 'weightKg', v_weight)
                     order by w.finished_at)
    from public.workout_logs w
    where w.user_id = v_user and w.logged_from = 'web' and w.health_saved_at is null
      and w.started_at is not null and w.finished_at is not null and w.finished_at >= now() - interval '3 days'
  ), '[]'::jsonb);
end $$;
revoke all on function public.shortcut_health_pending(text) from public;
revoke execute on function public.shortcut_health_pending(text) from authenticated;
grant execute on function public.shortcut_health_pending(text) to anon;
