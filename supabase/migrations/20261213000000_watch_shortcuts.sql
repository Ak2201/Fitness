-- Apple Watch Shortcuts ("What's next", "Log next set"). Like the watch app, a Shortcut works through its own
-- Supabase sign-in session (opened on the phone after you confirm your password), so every request runs as you
-- under RLS with the same workout code. A Shortcut can't refresh a session itself, so the server keeps the
-- session's tokens, encrypted with a server-only secret, in the watch device row; the Shortcut only holds a key
-- (fw_…, only its SHA-256 hash stored). Signing it out (watch_sign_out) deletes the row and ends the session.

alter table public.watch_devices
  add column kind text not null default 'app' check (kind in ('app', 'shortcut')),
  add column key_hash text unique check (key_hash ~ '^[0-9a-f]{64}$'),
  -- AES-256-GCM of the session tokens with the server's WATCH_KEY_SECRET: useless without the server.
  add column token_blob text check (char_length(token_blob) between 40 and 8000),
  -- The phone's time zone when the key was made, so "today" in a Shortcut means your today.
  add column timezone text check (char_length(timezone) between 1 and 64),
  add column key_window_started timestamptz,
  add column key_window_uses integer not null default 0,
  add constraint watch_devices_shortcut_key check (kind = 'app' or (key_hash is not null and token_blob is not null));

-- Users set the key, blob and time zone when they create a Shortcut key (insert); updates stay limited to
-- name and last_seen_at (20261212000000), so afterwards only the functions below change them.

-- The encrypted session for a Shortcut key (no session yet, so this runs for anon), counting the request against
-- an hourly limit. The server decrypts it with its secret; the database never sees the tokens in the clear.
create function public.watch_key_session(p_key_hash text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_row public.watch_devices;
begin
  if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid key' using errcode = '28000';
  end if;
  update public.watch_devices d
     set key_window_uses = case when d.key_window_started is null or d.key_window_started < now() - interval '1 hour' then 1 else d.key_window_uses + 1 end,
         key_window_started = case when d.key_window_started is null or d.key_window_started < now() - interval '1 hour' then now() else d.key_window_started end,
         last_seen_at = now()
   where d.key_hash = p_key_hash and d.kind = 'shortcut'
  returning * into v_row;
  if v_row.id is null then raise exception 'invalid key' using errcode = '28000'; end if;
  if v_row.key_window_uses > 300 then raise exception 'rate limited' using errcode = '53400'; end if;
  return jsonb_build_object('deviceId', v_row.id, 'blob', v_row.token_blob, 'timezone', v_row.timezone);
end $$;

-- Saves the refreshed (rotated) session for a key. Only the key's holder (via the server) can do this.
create function public.watch_key_store(p_key_hash text, p_blob text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_key_hash is null or p_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid key' using errcode = '28000';
  end if;
  update public.watch_devices d set token_blob = p_blob where d.key_hash = p_key_hash and d.kind = 'shortcut';
  if not found then raise exception 'invalid key' using errcode = '28000'; end if;
end $$;

revoke all on function public.watch_key_session(text) from public;
revoke all on function public.watch_key_store(text, text) from public;
grant execute on function public.watch_key_session(text) to anon;
grant execute on function public.watch_key_store(text, text) to anon;
revoke execute on function public.watch_key_session(text) from authenticated;
revoke execute on function public.watch_key_store(text, text) from authenticated;
