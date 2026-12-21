-- Messenger privacy smoke test. Run against a local database:
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/tests/messenger_smoke.sql
-- Everything runs in a transaction that is rolled back. Lines marked
-- "expect error" should print an ERROR; everything else should succeed.
\set ON_ERROR_STOP off
begin;
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
 ('00000000-0000-0000-0000-0000000000a1','m1@x.com','{}','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000b2','m2@x.com','{}','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000c3','m3@x.com','{}','authenticated','authenticated');
update public.profiles set username = 'm_' || right(id::text, 2)
 where id in ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000c3');
-- B only accepts messages from friends; A and B are not friends yet.
update public.profiles set who_can_message = 'friends' where id = '00000000-0000-0000-0000-0000000000b2';

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}',true);
\echo '--- A starts a chat with B (expect error: B is friends-only)'
savepoint s0;
select public.start_conversation('00000000-0000-0000-0000-0000000000b2');
rollback to s0;
\echo '--- A starts a chat with C and sends two messages'
select public.start_conversation('00000000-0000-0000-0000-0000000000c3') as conv \gset
select public.start_conversation('00000000-0000-0000-0000-0000000000c3') = :'conv' as "same chat reused";
select public.send_message(:'conv', 'hello C') is not null as "sent";
select public.send_message(:'conv', 'second') is not null as "sent";
\echo '--- A tries to attach a file that is not in this chat (expect error)'
savepoint s1;
select public.send_message(:'conv', '', '[{"path":"someone/else/x.png","name":"x.png"}]');
rollback to s1;
\echo '--- A tries to send an empty message (expect error)'
savepoint s2;
select public.send_message(:'conv', '   ');
rollback to s2;
\echo '--- A tries to write a message directly (expect error)'
savepoint s3;
insert into public.messages (conversation_id, sender_id, body) values (:'conv', '00000000-0000-0000-0000-0000000000a1', 'sneaky');
rollback to s3;

select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}',true);
\echo '--- B is not in the chat: sees 0 messages, 0 chats, and cannot send (expect error)'
select count(*) as "B sees messages" from public.messages;
select count(*) as "B sees chats" from public.my_conversations();
savepoint s4;
select public.send_message(:'conv', 'intruder');
rollback to s4;

select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}',true);
\echo '--- C sees the chat with 2 unread'
select unread_count, last_body from public.my_conversations();
select public.unread_message_count() as "C unread";
select public.mark_conversation_read(:'conv');
select public.unread_message_count() as "C unread after reading";
\echo '--- C cannot unsend A''s message (0 rows deleted)'
with d as (delete from public.messages where body = 'hello C' returning 1) select count(*) as "deleted" from d;
\echo '--- C clears the chat: sees 0 messages until a new one arrives'
select public.clear_conversation(:'conv');
select count(*) as "C sees after clear" from public.messages;
\echo '--- C blocks A; then A cannot send (expect error)'
insert into public.blocks values ('00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-0000000000a1',now());
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}',true);
savepoint s5;
select public.send_message(:'conv', 'are you there?');
rollback to s5;
\echo '--- A unsends their own message (1 row deleted)'
with d as (delete from public.messages where body = 'second' returning 1) select count(*) as "deleted" from d;
rollback;
