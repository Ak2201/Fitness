-- Phase 16 follow-ups found while merging the feature branches.

-- 1. Token-only functions: a Shortcut or API client has no session and calls them as anon. Supabase grants new functions
--    to authenticated by default; take that away like the older shortcut_* functions do.
revoke execute on function public.shortcut_health_pending(text) from authenticated;
revoke execute on function public.shortcut_health_mark_saved(text, uuid[]) from authenticated;
revoke execute on function public.api_read(text, text, date, date) from authenticated;

-- 2. Activities imported from Strava: source 'strava' with external ids 'strava-<activity id>'. External ids stay required
--    for imports and forbidden for manual entries.
alter table public.activity_logs
  drop constraint activity_logs_source_check,
  add constraint activity_logs_source_check check (source in ('manual', 'apple_health_import', 'strava')),
  drop constraint activity_logs_external_id_check,
  add constraint activity_logs_external_id_check check (external_id ~ '^ah-[0-9a-f]{16}$' or external_id ~ '^strava-[0-9]{1,20}$'),
  drop constraint activity_logs_check,
  add constraint activity_logs_check check ((source <> 'manual') = (external_id is not null)),
  add constraint activity_logs_external_id_matches_source
    check (external_id is null or (source = 'strava') = (external_id like 'strava-%'));

-- 3. "Ask coach about this workout" gets its own AI quota.
alter table public.ai_usage
  drop constraint ai_usage_feature_check,
  add constraint ai_usage_feature_check check (feature in ('parse_food', 'coach', 'adaptive_explain', 'weekly_summary', 'workout_review'));
