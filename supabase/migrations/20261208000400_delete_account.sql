-- Phase 8: "Delete my account". Removes the signed-in user from auth.users; every user table
-- references auth.users with ON DELETE CASCADE, so all their rows go with it. Progress photo files are
-- removed through the Storage API by the app first (Supabase doesn't allow deleting storage objects
-- with SQL). Only ever deletes the caller: there is no parameter.
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'not signed in' using errcode = '42501'; end if;
  delete from auth.users where id = v_user;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
