-- Lock down helper functions exposed through the API (Supabase security advisor).

-- Trigger functions and notify() are only meant to run from triggers.
-- Without this, any signed-in user could call /rpc/notify and send fake
-- notifications to anyone.
revoke execute on function public.notify(uuid, uuid, text, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.handle_block() from public, anon, authenticated;
revoke execute on function public.on_friendship_change() from public, anon, authenticated;
revoke execute on function public.on_follow() from public, anon, authenticated;
revoke execute on function public.on_scrap() from public, anon, authenticated;
revoke execute on function public.on_reaction() from public, anon, authenticated;
revoke execute on function public.on_comment() from public, anon, authenticated;
revoke execute on function public.on_post_insert() from public, anon, authenticated;
revoke execute on function public.on_post_tag() from public, anon, authenticated;

-- Row-level security helpers: signed-in users need them (policies run as the
-- caller), visitors who are not signed in do not.
revoke execute on function public.are_friends(uuid, uuid) from public, anon;
revoke execute on function public.is_blocked_between(uuid, uuid) from public, anon;
revoke execute on function public.can_scrap(uuid) from public, anon;
revoke execute on function public.can_view_post(public.posts) from public, anon;
revoke execute on function public.can_view_post_id(uuid) from public, anon;
revoke execute on function public.home_feed(timestamptz, int) from public, anon;
grant execute on function public.are_friends(uuid, uuid) to authenticated;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;
grant execute on function public.can_scrap(uuid) to authenticated;
grant execute on function public.can_view_post(public.posts) to authenticated;
grant execute on function public.can_view_post_id(uuid) to authenticated;
grant execute on function public.home_feed(timestamptz, int) to authenticated;

-- Blocks are private: only answer questions about blocks that involve the
-- person asking, so nobody can probe who blocked whom.
create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is not null and auth.uid() not in (a, b) then false
    else exists (
      select 1 from public.blocks bl
      where (bl.blocker_id = a and bl.blocked_id = b)
         or (bl.blocker_id = b and bl.blocked_id = a)
    )
  end;
$$;
