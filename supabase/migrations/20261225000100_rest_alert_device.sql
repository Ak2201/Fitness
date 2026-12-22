-- Rest-over push only to the device that is resting. The alert stays one row per user (RLS unchanged); it now remembers
-- the push endpoint of the browser that set it. The app only stores an endpoint that is one of the user's own
-- push_subscriptions; the join below also keys on user_id, so a stray endpoint can never reach someone else.
-- Null endpoint (older clients, or a browser that couldn't read its subscription) keeps the old behaviour: every device.
alter table public.rest_alerts
  add column endpoint text check (endpoint ~ '^https://' and char_length(endpoint) <= 1000);

create or replace function private.take_due_rest_alerts(p_now timestamptz) returns table (endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = '' as $$
begin
  return query
  with due as (delete from public.rest_alerts r where r.due_at <= p_now returning r.user_id, r.endpoint)
  select p.endpoint, p.p256dh, p.auth
    from due join public.push_subscriptions p
      on p.user_id = due.user_id and (due.endpoint is null or p.endpoint = due.endpoint);
end $$;
revoke all on function private.take_due_rest_alerts(timestamptz) from public, anon, authenticated;
