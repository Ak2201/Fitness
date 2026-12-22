-- Pairing guard: count only WRONG codes against the 10-per-10-minutes limit per address (a correct code
-- no longer uses up a try). Otherwise unchanged from 20261212000000_watch.sql.
create or replace function public.watch_claim_pairing(p_code_hash text, p_ip_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_uses integer; v_device uuid; v_payload text;
begin
  if p_code_hash is null or p_code_hash !~ '^[0-9a-f]{64}$' or p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid input' using errcode = '22023';
  end if;
  select case when a.window_started < now() - interval '10 minutes' then 0 else a.uses end into v_uses
    from private.watch_pair_attempts a where a.ip_hash = p_ip_hash;
  if coalesce(v_uses, 0) >= 10 then raise exception 'rate limited' using errcode = '53400'; end if;

  delete from public.watch_pairings p where p.expires_at < now();
  delete from public.watch_pairings p where p.code_hash = p_code_hash
  returning p.device_id, p.payload into v_device, v_payload;
  if v_device is null then
    insert into private.watch_pair_attempts as a (ip_hash, window_started, uses) values (p_ip_hash, now(), 1)
    on conflict (ip_hash) do update set
      uses = case when a.window_started < now() - interval '10 minutes' then 1 else a.uses + 1 end,
      window_started = case when a.window_started < now() - interval '10 minutes' then now() else a.window_started end;
    return null;
  end if;
  update public.watch_devices d set paired_at = now(), last_seen_at = now() where d.id = v_device;
  return jsonb_build_object('deviceId', v_device, 'payload', v_payload);
end $$;
