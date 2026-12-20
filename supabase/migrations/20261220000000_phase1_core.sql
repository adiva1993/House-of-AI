-- SocialBird Phase 1: profiles, friends, follows, scrapbook, posts, media,
-- reactions, comments, shares, notifications, blocks, mutes and reports.

create extension if not exists citext with schema extensions;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username extensions.citext unique
    check (username ~ '^[a-zA-Z0-9_]{3,24}$'),
  display_name text not null default '' check (char_length(display_name) <= 60),
  bio text not null default '' check (char_length(bio) <= 160),
  about text not null default '' check (char_length(about) <= 2000),
  interests text[] not null default '{}',
  city text not null default '' check (char_length(city) <= 80),
  country text check (country is null or country ~ '^[A-Z]{2}$'),
  relationship_status text check (
    relationship_status is null or relationship_status in
    ('single', 'in_a_relationship', 'engaged', 'married', 'its_complicated')
  ),
  birthday date,
  avatar_url text,
  cover_url text,
  is_private boolean not null default false,
  -- Per-field privacy: {"birthday": "friends", "city": "everyone", ...}
  field_privacy jsonb not null default '{}'::jsonb,
  who_can_scrap text not null default 'friends'
    check (who_can_scrap in ('everyone', 'friends', 'nobody')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Create an empty profile for every new auth user.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Social graph: friendships, follows, blocks, mutes
-- ---------------------------------------------------------------------------
create table public.friendships (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
-- Only one friendship row per pair, whichever direction it was sent in.
create unique index friendships_pair_idx on public.friendships
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id, status);

create table public.follows (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index follows_followee_idx on public.follows (followee_id);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index blocks_blocked_idx on public.blocks (blocked_id);

create table public.mutes (
  muter_id uuid not null references public.profiles (id) on delete cascade,
  muted_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (muter_id, muted_id),
  check (muter_id <> muted_id)
);

-- Helper functions used by row level security. SECURITY DEFINER so they can
-- read the graph tables without recursing through their own policies.
create function public.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester_id = a and f.addressee_id = b)
        or (f.requester_id = b and f.addressee_id = a))
  );
$$;

create function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks bl
    where (bl.blocker_id = a and bl.blocked_id = b)
       or (bl.blocker_id = b and bl.blocked_id = a)
  );
$$;

-- When someone blocks a user, drop any friendship and follows between them.
create function public.handle_block()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.friendships
  where (requester_id = new.blocker_id and addressee_id = new.blocked_id)
     or (requester_id = new.blocked_id and addressee_id = new.blocker_id);
  delete from public.follows
  where (follower_id = new.blocker_id and followee_id = new.blocked_id)
     or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  return new;
end;
$$;

create trigger on_block_created after insert on public.blocks
  for each row execute function public.handle_block();

-- ---------------------------------------------------------------------------
-- Scrapbook
-- ---------------------------------------------------------------------------
create table public.scraps (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index scraps_profile_idx on public.scraps (profile_id, created_at desc);

create function public.can_scrap(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then false
    when auth.uid() = target then true
    when public.is_blocked_between(auth.uid(), target) then false
    else coalesce((
      select case p.who_can_scrap
        when 'everyone' then true
        when 'friends' then public.are_friends(auth.uid(), target)
        else false
      end
      from public.profiles p where p.id = target
    ), false)
  end;
$$;

-- ---------------------------------------------------------------------------
-- Posts, media, tags
-- ---------------------------------------------------------------------------
create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 5000),
  feeling text check (feeling is null or char_length(feeling) <= 40),
  feeling_emoji text check (feeling_emoji is null or char_length(feeling_emoji) <= 16),
  location text check (location is null or char_length(location) <= 120),
  visibility text not null default 'friends'
    check (visibility in ('public', 'friends', 'only_me')),
  shared_post_id uuid references public.posts (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index posts_author_idx on public.posts (author_id, created_at desc);
create index posts_created_idx on public.posts (created_at desc);
create index posts_shared_idx on public.posts (shared_post_id);

create trigger posts_touch before update on public.posts
  for each row execute function public.touch_updated_at();

create function public.can_view_post(p public.posts)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() = p.author_id then true
    when auth.uid() is not null
      and public.is_blocked_between(auth.uid(), p.author_id) then false
    when p.visibility = 'public' then not coalesce(
      (select pr.is_private from public.profiles pr where pr.id = p.author_id), false
    ) or public.are_friends(auth.uid(), p.author_id)
    when p.visibility = 'friends' then public.are_friends(auth.uid(), p.author_id)
    else false
  end;
$$;

create function public.can_view_post_id(post uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select public.can_view_post(p) from public.posts p where p.id = post),
    false
  );
$$;

create table public.post_media (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  kind text not null check (kind in ('image', 'video')),
  path text not null,
  position smallint not null default 0 check (position between 0 and 9),
  width integer,
  height integer,
  created_at timestamptz not null default now()
);
create index post_media_post_idx on public.post_media (post_id, position);

create table public.post_tags (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Reactions and comments
-- ---------------------------------------------------------------------------
create table public.reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'like'
    check (kind in ('like', 'love', 'laugh', 'wow', 'sad', 'angry')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index reactions_user_idx on public.reactions (user_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index comments_post_idx on public.comments (post_id, created_at);

create table public.comment_reactions (
  comment_id uuid not null references public.comments (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null default 'like'
    check (kind in ('like', 'love', 'laugh', 'wow', 'sad', 'angry')),
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  actor_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in (
    'friend_request', 'friend_accept', 'follow', 'scrap',
    'reaction', 'comment', 'reply', 'share', 'mention', 'tag'
  )),
  post_id uuid references public.posts (id) on delete cascade,
  comment_id uuid references public.comments (id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);

create function public.notify(
  recipient uuid, actor uuid, k text, post uuid default null, comment uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if recipient is null or recipient = actor then
    return;
  end if;
  if public.is_blocked_between(recipient, actor) then
    return;
  end if;
  if exists (select 1 from public.mutes m where m.muter_id = recipient and m.muted_id = actor) then
    return;
  end if;
  insert into public.notifications (user_id, actor_id, kind, post_id, comment_id)
  values (recipient, actor, k, post, comment);
end;
$$;

create function public.on_friendship_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.notify(new.addressee_id, new.requester_id, 'friend_request');
  elsif tg_op = 'UPDATE' and old.status = 'pending' and new.status = 'accepted' then
    perform public.notify(new.requester_id, new.addressee_id, 'friend_accept');
  end if;
  return new;
end;
$$;
create trigger friendships_notify after insert or update on public.friendships
  for each row execute function public.on_friendship_change();

create function public.on_follow()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify(new.followee_id, new.follower_id, 'follow');
  return new;
end;
$$;
create trigger follows_notify after insert on public.follows
  for each row execute function public.on_follow();

create function public.on_scrap()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify(new.profile_id, new.author_id, 'scrap');
  return new;
end;
$$;
create trigger scraps_notify after insert on public.scraps
  for each row execute function public.on_scrap();

create function public.on_reaction()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify(
    (select author_id from public.posts where id = new.post_id),
    new.user_id, 'reaction', new.post_id
  );
  return new;
end;
$$;
create trigger reactions_notify after insert on public.reactions
  for each row execute function public.on_reaction();

create function public.on_comment()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  post_author uuid;
  parent_author uuid;
begin
  select author_id into post_author from public.posts where id = new.post_id;
  if new.parent_id is not null then
    select author_id into parent_author from public.comments where id = new.parent_id;
    perform public.notify(parent_author, new.author_id, 'reply', new.post_id, new.id);
  end if;
  if parent_author is distinct from post_author then
    perform public.notify(post_author, new.author_id, 'comment', new.post_id, new.id);
  end if;
  return new;
end;
$$;
create trigger comments_notify after insert on public.comments
  for each row execute function public.on_comment();

create function public.on_post_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.shared_post_id is not null then
    perform public.notify(
      (select author_id from public.posts where id = new.shared_post_id),
      new.author_id, 'share', new.id
    );
  end if;
  return new;
end;
$$;
create trigger posts_notify after insert on public.posts
  for each row execute function public.on_post_insert();

create function public.on_post_tag()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.notify(
    new.user_id,
    (select author_id from public.posts where id = new.post_id),
    'tag', new.post_id
  );
  return new;
end;
$$;
create trigger post_tags_notify after insert on public.post_tags
  for each row execute function public.on_post_tag();

-- ---------------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'scrap', 'profile')),
  target_id uuid not null,
  reason text not null check (reason in (
    'spam', 'harassment', 'hate', 'nudity', 'violence', 'false_information', 'other'
  )),
  details text not null default '' check (char_length(details) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewed', 'actioned', 'dismissed')),
  created_at timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.friendships enable row level security;
alter table public.follows enable row level security;
alter table public.blocks enable row level security;
alter table public.mutes enable row level security;
alter table public.scraps enable row level security;
alter table public.posts enable row level security;
alter table public.post_media enable row level security;
alter table public.post_tags enable row level security;
alter table public.reactions enable row level security;
alter table public.comments enable row level security;
alter table public.comment_reactions enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;

-- Profiles: signed-in users see profiles unless blocked. Private profiles
-- still show their basic card; posts are protected separately.
create policy "profiles readable" on public.profiles for select to authenticated
  using (not public.is_blocked_between(auth.uid(), id));
create policy "own profile update" on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Friendships
create policy "see own friendships" on public.friendships for select to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid()
    or (status = 'accepted' and not public.is_blocked_between(auth.uid(), requester_id)
        and not public.is_blocked_between(auth.uid(), addressee_id)));
create policy "send friend request" on public.friendships for insert to authenticated
  with check (requester_id = auth.uid() and status = 'pending'
    and not public.is_blocked_between(requester_id, addressee_id));
create policy "accept friend request" on public.friendships for update to authenticated
  using (addressee_id = auth.uid() and status = 'pending')
  with check (addressee_id = auth.uid() and status = 'accepted');
create policy "remove friendship" on public.friendships for delete to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- Follows
create policy "see follows" on public.follows for select to authenticated using (true);
create policy "follow" on public.follows for insert to authenticated
  with check (follower_id = auth.uid()
    and not public.is_blocked_between(follower_id, followee_id));
create policy "unfollow" on public.follows for delete to authenticated
  using (follower_id = auth.uid());

-- Blocks and mutes are private to the person who made them.
create policy "own blocks" on public.blocks for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());
create policy "own mutes" on public.mutes for all to authenticated
  using (muter_id = auth.uid()) with check (muter_id = auth.uid());

-- Scraps: visible to anyone who can see the profile and is not blocked by
-- the author; writing follows the profile owner's setting.
create policy "read scraps" on public.scraps for select to authenticated
  using (not public.is_blocked_between(auth.uid(), profile_id)
    and not public.is_blocked_between(auth.uid(), author_id));
create policy "write scraps" on public.scraps for insert to authenticated
  with check (author_id = auth.uid() and public.can_scrap(profile_id));
create policy "delete scraps" on public.scraps for delete to authenticated
  using (author_id = auth.uid() or profile_id = auth.uid());

-- Posts
create policy "read posts" on public.posts for select to authenticated
  using (public.can_view_post(posts));
create policy "create posts" on public.posts for insert to authenticated
  with check (author_id = auth.uid()
    and (shared_post_id is null or public.can_view_post_id(shared_post_id)));
create policy "edit own posts" on public.posts for update to authenticated
  using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "delete own posts" on public.posts for delete to authenticated
  using (author_id = auth.uid());

-- Media and tags follow their post.
create policy "read media" on public.post_media for select to authenticated
  using (public.can_view_post_id(post_id));
create policy "add media" on public.post_media for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()));
create policy "delete media" on public.post_media for delete to authenticated
  using (exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()));

create policy "read tags" on public.post_tags for select to authenticated
  using (public.can_view_post_id(post_id));
create policy "add tags" on public.post_tags for insert to authenticated
  with check (exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid())
    and public.are_friends(auth.uid(), user_id));
create policy "remove tags" on public.post_tags for delete to authenticated
  using (user_id = auth.uid()
    or exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()));

-- Reactions
create policy "read reactions" on public.reactions for select to authenticated
  using (public.can_view_post_id(post_id));
create policy "react" on public.reactions for insert to authenticated
  with check (user_id = auth.uid() and public.can_view_post_id(post_id));
create policy "change reaction" on public.reactions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "remove reaction" on public.reactions for delete to authenticated
  using (user_id = auth.uid());

-- Comments
create policy "read comments" on public.comments for select to authenticated
  using (public.can_view_post_id(post_id)
    and not public.is_blocked_between(auth.uid(), author_id));
create policy "write comments" on public.comments for insert to authenticated
  with check (author_id = auth.uid() and public.can_view_post_id(post_id)
    and (parent_id is null or exists (
      select 1 from public.comments c where c.id = parent_id and c.post_id = comments.post_id)));
create policy "delete comments" on public.comments for delete to authenticated
  using (author_id = auth.uid()
    or exists (select 1 from public.posts p where p.id = post_id and p.author_id = auth.uid()));

create policy "read comment reactions" on public.comment_reactions for select to authenticated
  using (exists (select 1 from public.comments c where c.id = comment_id
    and public.can_view_post_id(c.post_id)));
create policy "react to comment" on public.comment_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.comments c
    where c.id = comment_id and public.can_view_post_id(c.post_id)));
create policy "remove comment reaction" on public.comment_reactions for delete to authenticated
  using (user_id = auth.uid());

-- Notifications: only the recipient reads them or marks them read.
create policy "read own notifications" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "mark own notifications" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own notifications" on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- Reports: users file them and see their own; moderators use the service role.
create policy "file report" on public.reports for insert to authenticated
  with check (reporter_id = auth.uid());
create policy "see own reports" on public.reports for select to authenticated
  using (reporter_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Views used by the app
-- ---------------------------------------------------------------------------
-- Per-post counts. security_invoker keeps the caller's RLS in force.
create view public.post_stats with (security_invoker = true) as
select
  p.id as post_id,
  (select count(*) from public.reactions r where r.post_id = p.id) as reaction_count,
  (select count(*) from public.comments c where c.post_id = p.id) as comment_count,
  (select count(*) from public.posts s where s.shared_post_id = p.id) as share_count
from public.posts p;

-- Home feed: own posts, friends' posts, and public posts from people you
-- follow, minus muted authors. RLS on posts still applies.
create function public.home_feed(before timestamptz default now(), page_size int default 20)
returns setof public.posts
language sql
stable
security invoker
set search_path = ''
as $$
  select p.* from public.posts p
  where p.created_at < before
    and (
      p.author_id = auth.uid()
      or public.are_friends(auth.uid(), p.author_id)
      or exists (select 1 from public.follows f
                 where f.follower_id = auth.uid() and f.followee_id = p.author_id)
    )
    and not exists (select 1 from public.mutes m
                    where m.muter_id = auth.uid() and m.muted_id = p.author_id)
  order by p.created_at desc
  limit least(page_size, 50);
$$;

-- ---------------------------------------------------------------------------
-- Storage: one public bucket for photos and videos. Each user writes only in
-- a folder named after their user id. Files are public by URL; posts that
-- link to them are protected by RLS above.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'media', 'media', true, 104857600,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'video/quicktime']
)
on conflict (id) do nothing;

create policy "upload own media" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "update own media" on storage.objects for update to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "delete own media" on storage.objects for delete to authenticated
  using (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);
