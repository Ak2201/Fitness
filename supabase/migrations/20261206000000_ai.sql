-- Phase 6: AI usage/quotas and weekly calorie adjustments.

-- ============================================================================
-- ai_usage: one row per AI call (also the source for rate limits and cost)
-- ============================================================================
create table public.ai_usage (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  feature       text not null check (feature in ('parse_food', 'coach', 'adaptive_explain')),
  input_tokens  int not null default 0 check (input_tokens >= 0),
  output_tokens int not null default 0 check (output_tokens >= 0),
  created_at    timestamptz not null default now()
);
create index ai_usage_user_feature_time_idx on public.ai_usage (user_id, feature, created_at desc);

alter table public.ai_usage enable row level security;
create policy ai_usage_select on public.ai_usage
  for select to authenticated using ((select auth.uid()) = user_id);
create policy ai_usage_insert on public.ai_usage
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy ai_usage_update on public.ai_usage
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- ai_quota_take: if the caller is under both limits for a feature, records a usage row and returns
-- its id; otherwise returns null. Serialised per user+feature so parallel requests can't overshoot.
-- security invoker: counts and inserts go through RLS as the caller.
create function public.ai_quota_take(p_feature text, p_per_hour int, p_per_day int)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_hour int;
  v_day int;
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  if p_per_hour not between 1 and 1000 or p_per_day not between 1 and 10000 then
    raise exception 'invalid limits';
  end if;

  perform pg_advisory_xact_lock(hashtext(v_uid::text || ':' || p_feature));

  select count(*) filter (where created_at > now() - interval '1 hour'),
         count(*) filter (where created_at > now() - interval '1 day')
    into v_hour, v_day
    from public.ai_usage
   where user_id = v_uid and feature = p_feature and created_at > now() - interval '1 day';

  if v_hour >= p_per_hour or v_day >= p_per_day then
    return null;
  end if;

  insert into public.ai_usage (user_id, feature) values (v_uid, p_feature) returning id into v_id;
  return v_id;
end;
$$;

revoke execute on function public.ai_quota_take(text, int, int) from public, anon;
grant execute on function public.ai_quota_take(text, int, int) to authenticated;

-- ============================================================================
-- plan_adjustments: weekly calorie suggestions (decided in code; AI only explains)
-- ============================================================================
create table public.plan_adjustments (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id                uuid not null references public.plans (id) on delete cascade,
  created_on             date not null,
  observed_kg_per_week   numeric(4, 2) not null,
  planned_kg_per_week    numeric(4, 2) not null,
  suggested_delta        int not null check (suggested_delta in (-150, -100, 0, 100, 150)),
  reason                 text not null check (char_length(reason) <= 40),
  explanation            text check (char_length(explanation) <= 1200),
  status                 text not null default 'suggested' check (status in ('suggested', 'applied', 'dismissed')),
  applied_plan_id        uuid references public.plans (id) on delete set null,
  created_at             timestamptz not null default now(),
  unique (plan_id, created_on)
);
create index plan_adjustments_user_created_idx on public.plan_adjustments (user_id, created_on desc);

alter table public.plan_adjustments enable row level security;
create policy plan_adjustments_select on public.plan_adjustments
  for select to authenticated using ((select auth.uid()) = user_id);
create policy plan_adjustments_insert on public.plan_adjustments
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (select 1 from public.plans p where p.id = plan_id and p.user_id = (select auth.uid()))
  );
create policy plan_adjustments_update on public.plan_adjustments
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy plan_adjustments_delete on public.plan_adjustments
  for delete to authenticated using ((select auth.uid()) = user_id);
