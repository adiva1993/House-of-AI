-- SocialBird Messenger: one-to-one conversations with text, photos, videos,
-- voice and any other file.
--
-- Messages are written only through send_message(), which checks that the
-- sender belongs to the conversation, that nobody is blocked and that the
-- other person accepts messages from them. Files live in a PRIVATE storage
-- bucket and can only be read by the two people in the conversation.

-- ---------------------------------------------------------------------------
-- Who can message you
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column who_can_message text not null default 'everyone'
    check (who_can_message in ('everyone', 'friends', 'nobody'));

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  -- "smaller-id:larger-id" for one-to-one chats, so each pair has one chat.
  dm_key text unique,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz not null default now(),
  -- Set when this person deletes the chat on their side; older messages
  -- stay hidden for them. The chat comes back when a new message arrives.
  cleared_at timestamptz,
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members (user_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 4000),
  created_at timestamptz not null default now()
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc);

create table public.message_attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  kind text not null check (kind in ('image', 'video', 'audio', 'file')),
  path text not null check (char_length(path) <= 400),
  name text not null check (char_length(name) between 1 and 255),
  mime_type text not null default 'application/octet-stream' check (char_length(mime_type) <= 255),
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  width integer,
  height integer,
  position smallint not null default 0 check (position between 0 and 9),
  created_at timestamptz not null default now()
);
create index message_attachments_message_idx on public.message_attachments (message_id, position);
create index message_attachments_conversation_idx on public.message_attachments (conversation_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function public.is_conversation_member(conv uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.conversation_members m
    where m.conversation_id = conv and m.user_id = auth.uid()
  );
$$;

-- Can the signed-in user start a chat with, or send a message to, target?
create function public.can_message_user(target uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null or target is null then false
    when auth.uid() = target then false
    when public.is_blocked_between(auth.uid(), target) then false
    else coalesce((
      select case p.who_can_message
        when 'everyone' then true
        when 'friends' then public.are_friends(auth.uid(), target)
        else false
      end
      from public.profiles p where p.id = target and p.username is not null
    ), false)
  end;
$$;

-- The other person in a one-to-one chat.
create function public.conversation_peer(conv uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id from public.conversation_members m
  where m.conversation_id = conv and m.user_id <> auth.uid()
  limit 1;
$$;

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.message_attachments enable row level security;

-- Members read their chats. Writes go through the functions below.
create policy "members read conversations" on public.conversations for select to authenticated
  using (public.is_conversation_member(id));

create policy "members read membership" on public.conversation_members for select to authenticated
  using (public.is_conversation_member(conversation_id));

create policy "members read messages" on public.messages for select to authenticated
  using (
    public.is_conversation_member(conversation_id)
    and created_at > coalesce((
      select m.cleared_at from public.conversation_members m
      where m.conversation_id = messages.conversation_id and m.user_id = auth.uid()
    ), '-infinity'::timestamptz)
  );
-- "Unsend": people can delete their own messages for everyone.
create policy "unsend own messages" on public.messages for delete to authenticated
  using (sender_id = auth.uid());

create policy "members read attachments" on public.message_attachments for select to authenticated
  using (public.is_conversation_member(conversation_id));

-- ---------------------------------------------------------------------------
-- Functions the app calls
-- ---------------------------------------------------------------------------

-- Opens the one-to-one chat with another person, creating it if needed.
create function public.start_conversation(other uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  key text;
  conv uuid;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if other is null or other = me then
    raise exception 'pick someone else to message' using errcode = '22023';
  end if;
  key := least(me, other)::text || ':' || greatest(me, other)::text;

  select c.id into conv from public.conversations c where c.dm_key = key;
  if conv is not null then
    -- An existing chat can always be opened (to read history), even if new
    -- messages are no longer allowed.
    if public.is_blocked_between(me, other) then
      raise exception 'you can''t message this person' using errcode = '42501';
    end if;
    return conv;
  end if;

  if not public.can_message_user(other) then
    raise exception 'this person isn''t accepting messages from you' using errcode = '42501';
  end if;

  insert into public.conversations (dm_key) values (key)
  on conflict (dm_key) do update set dm_key = excluded.dm_key
  returning id into conv;
  insert into public.conversation_members (conversation_id, user_id)
  values (conv, me), (conv, other)
  on conflict do nothing;
  return conv;
end;
$$;

-- Sends a message with optional attachments. Attachments must already be
-- uploaded to the chat bucket under "<conversation id>/<sender id>/".
create function public.send_message(conv uuid, body text default '', attachments jsonb default '[]'::jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  peer uuid;
  msg uuid;
  att jsonb;
  pos int := 0;
  prefix text;
begin
  if me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not public.is_conversation_member(conv) then
    raise exception 'not a member of this chat' using errcode = '42501';
  end if;
  peer := public.conversation_peer(conv);
  if peer is null or not public.can_message_user(peer) then
    raise exception 'this person isn''t accepting messages from you' using errcode = '42501';
  end if;

  body := coalesce(btrim(body), '');
  attachments := coalesce(attachments, '[]'::jsonb);
  if jsonb_typeof(attachments) <> 'array' or jsonb_array_length(attachments) > 10 then
    raise exception 'up to 10 files per message' using errcode = '22023';
  end if;
  if body = '' and jsonb_array_length(attachments) = 0 then
    raise exception 'message is empty' using errcode = '22023';
  end if;

  insert into public.messages (conversation_id, sender_id, body)
  values (conv, me, body)
  returning id into msg;

  prefix := conv::text || '/' || me::text || '/';
  for att in select * from jsonb_array_elements(attachments) loop
    if left(att ->> 'path', length(prefix)) <> prefix or (att ->> 'path') like '%..%' then
      raise exception 'file does not belong to this chat' using errcode = '42501';
    end if;
    if not exists (
      select 1 from storage.objects o where o.bucket_id = 'chat' and o.name = att ->> 'path'
    ) then
      raise exception 'file was not uploaded' using errcode = '22023';
    end if;
    insert into public.message_attachments
      (message_id, conversation_id, kind, path, name, mime_type, size_bytes, width, height, position)
    values (
      msg, conv,
      coalesce(att ->> 'kind', 'file'),
      att ->> 'path',
      left(coalesce(nullif(att ->> 'name', ''), 'file'), 255),
      left(coalesce(nullif(att ->> 'mime_type', ''), 'application/octet-stream'), 255),
      coalesce((att ->> 'size_bytes')::bigint, 0),
      (att ->> 'width')::int,
      (att ->> 'height')::int,
      pos
    );
    pos := pos + 1;
  end loop;

  update public.conversations set last_message_at = now() where id = conv;
  -- Sending counts as reading, and brings back a chat the sender had cleared.
  update public.conversation_members set last_read_at = now()
  where conversation_id = conv and user_id = me;
  return msg;
end;
$$;

-- Marks a chat as read up to now.
create function public.mark_conversation_read(conv uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.conversation_members set last_read_at = now()
  where conversation_id = conv and user_id = auth.uid();
$$;

-- Deletes a chat on the caller's side only.
create function public.clear_conversation(conv uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.conversation_members set cleared_at = now(), last_read_at = now()
  where conversation_id = conv and user_id = auth.uid();
$$;

-- The signed-in user's inbox: one row per chat with the other person, the
-- latest message and how many messages are unread.
create function public.my_conversations()
returns table (
  conversation_id uuid,
  peer_id uuid,
  last_message_at timestamptz,
  last_body text,
  last_sender_id uuid,
  last_attachment_kind text,
  last_attachment_count int,
  unread_count int,
  peer_last_read_at timestamptz
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    c.id,
    peer.user_id,
    c.last_message_at,
    lm.body,
    lm.sender_id,
    la.kind,
    coalesce(la.n, 0)::int,
    (select count(*) from public.messages x
       where x.conversation_id = c.id and x.sender_id <> auth.uid()
         and x.created_at > me.last_read_at)::int,
    peer.last_read_at
  from public.conversation_members me
  join public.conversations c on c.id = me.conversation_id
  join public.conversation_members peer
    on peer.conversation_id = c.id and peer.user_id <> me.user_id
  left join lateral (
    select m.id, m.body, m.sender_id from public.messages m
    where m.conversation_id = c.id
    order by m.created_at desc limit 1
  ) lm on true
  left join lateral (
    select min(a.kind) as kind, count(*) as n from public.message_attachments a
    where a.message_id = lm.id
  ) la on true
  where me.user_id = auth.uid()
    and lm.id is not null
  order by c.last_message_at desc;
$$;

-- Total unread messages, for the badge in the menu.
create function public.unread_message_count()
returns int
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*)::int
  from public.conversation_members me
  join public.messages m on m.conversation_id = me.conversation_id
  where me.user_id = auth.uid()
    and m.sender_id <> auth.uid()
    and m.created_at > me.last_read_at;
$$;

revoke execute on function public.is_conversation_member(uuid) from public, anon;
revoke execute on function public.can_message_user(uuid) from public, anon;
revoke execute on function public.conversation_peer(uuid) from public, anon;
revoke execute on function public.start_conversation(uuid) from public, anon;
revoke execute on function public.send_message(uuid, text, jsonb) from public, anon;
revoke execute on function public.mark_conversation_read(uuid) from public, anon;
revoke execute on function public.clear_conversation(uuid) from public, anon;
revoke execute on function public.my_conversations() from public, anon;
revoke execute on function public.unread_message_count() from public, anon;
grant execute on function public.is_conversation_member(uuid) to authenticated;
grant execute on function public.can_message_user(uuid) to authenticated;
grant execute on function public.conversation_peer(uuid) to authenticated;
grant execute on function public.start_conversation(uuid) to authenticated;
grant execute on function public.send_message(uuid, text, jsonb) to authenticated;
grant execute on function public.mark_conversation_read(uuid) to authenticated;
grant execute on function public.clear_conversation(uuid) to authenticated;
grant execute on function public.my_conversations() to authenticated;
grant execute on function public.unread_message_count() to authenticated;

-- ---------------------------------------------------------------------------
-- Live updates: new messages, unsends and read receipts
-- ---------------------------------------------------------------------------
alter table public.messages replica identity full;
alter table public.conversation_members replica identity full;
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.messages, public.conversation_members;
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Storage: a PRIVATE bucket for chat files of any type, up to 50 MB each.
-- Paths are "<conversation id>/<uploader id>/<random>/<file name>".
-- Only the people in the chat can read them, through short-lived links.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 52428800, null)
on conflict (id) do nothing;

create policy "chat members read files" on storage.objects for select to authenticated
  using (
    bucket_id = 'chat'
    and exists (
      select 1 from public.conversation_members m
      where m.conversation_id::text = (storage.foldername(name))[1]
        and m.user_id = auth.uid()
    )
  );
create policy "chat members upload files" on storage.objects for insert to authenticated
  with check (
    bucket_id = 'chat'
    and (storage.foldername(name))[2] = auth.uid()::text
    and exists (
      select 1 from public.conversation_members m
      where m.conversation_id::text = (storage.foldername(name))[1]
        and m.user_id = auth.uid()
    )
  );
create policy "chat uploaders delete files" on storage.objects for delete to authenticated
  using (bucket_id = 'chat' and (storage.foldername(name))[2] = auth.uid()::text);
