-- Minimal stand-in for what Supabase provides before our migrations run:
-- the API roles, auth.users, auth.uid(), and Supabase's default grants on the public schema.
-- (Supabase grants table access to anon/authenticated by default, so RLS is the only thing
-- protecting rows. That's exactly what these tests check.)

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text
);

-- Same contract as Supabase: the user id comes from the JWT claims set for the request.
create function auth.uid() returns uuid
language sql stable
as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    ),
    ''
  )::uuid
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

-- Supabase Vault (the decrypted view) for functions that read secrets.
create schema vault;
create table vault.decrypted_secrets (name text primary key, decrypted_secret text);
