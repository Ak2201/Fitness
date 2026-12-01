-- Phase 8: body measurements, private progress photos, weekly check-in summaries.

-- ── Measurements (cm), one row per day ────────────────────────────────────────────────────
create table public.body_measurements (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  measured_on date not null,
  waist_cm    numeric(5, 1) check (waist_cm between 30 and 250),
  chest_cm    numeric(5, 1) check (chest_cm between 40 and 250),
  hips_cm     numeric(5, 1) check (hips_cm between 40 and 250),
  arm_cm      numeric(5, 1) check (arm_cm between 10 and 100),
  thigh_cm    numeric(5, 1) check (thigh_cm between 20 and 150),
  neck_cm     numeric(5, 1) check (neck_cm between 20 and 80),
  created_at  timestamptz not null default now(),
  unique (user_id, measured_on),
  check (num_nonnulls(waist_cm, chest_cm, hips_cm, arm_cm, thigh_cm, neck_cm) > 0)
);
alter table public.body_measurements enable row level security;
create policy body_measurements_select on public.body_measurements
  for select to authenticated using ((select auth.uid()) = user_id);
create policy body_measurements_insert on public.body_measurements
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy body_measurements_update on public.body_measurements
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy body_measurements_delete on public.body_measurements
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ── Progress photos: files live in the private 'progress-photos' bucket under <user id>/ ──────
create table public.progress_photos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  taken_on     date not null,
  pose         text not null check (pose in ('front', 'side', 'back')),
  storage_path text not null unique check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|webp)$'),
  width        integer not null check (width between 100 and 4000),
  height       integer not null check (height between 100 and 4000),
  created_at   timestamptz not null default now(),
  check (split_part(storage_path, '/', 1) = user_id::text)
);
create index progress_photos_user_day_idx on public.progress_photos (user_id, taken_on desc);
alter table public.progress_photos enable row level security;
create policy progress_photos_select on public.progress_photos
  for select to authenticated using ((select auth.uid()) = user_id);
create policy progress_photos_insert on public.progress_photos
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy progress_photos_delete on public.progress_photos
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Bucket and its access rules: private, 5 MB, JPEG/WebP only; each user only their own folder.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('progress-photos', 'progress-photos', false, 5242880, array['image/jpeg', 'image/webp'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

    create policy progress_photos_files_select on storage.objects
      for select to authenticated
      using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
    create policy progress_photos_files_insert on storage.objects
      for insert to authenticated
      with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
    create policy progress_photos_files_delete on storage.objects
      for delete to authenticated
      using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
  end if;
end $$;

-- ── AI: the weekly check-in summary is a new metered feature ─────────────────────────────
alter table public.ai_usage drop constraint if exists ai_usage_feature_check;
alter table public.ai_usage
  add constraint ai_usage_feature_check check (feature in ('parse_food', 'coach', 'adaptive_explain', 'weekly_summary'));
