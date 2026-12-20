-- Row level security smoke test. Run against a local database:
--   psql "$(npx supabase status -o env | grep DB_URL | cut -d= -f2- | tr -d '"')" -f supabase/tests/rls_smoke.sql
-- Everything runs in a transaction that is rolled back.
\set ON_ERROR_STOP off
begin;
-- three users
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
 ('00000000-0000-0000-0000-0000000000a1','t1@x.com','{}','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000b2','t2@x.com','{}','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000c3','t3@x.com','{}','authenticated','authenticated');
update public.profiles set username = 'u_' || right(id::text, 2);
-- a and b are friends
insert into public.friendships values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b2','accepted',now(),now());
insert into public.posts (id, author_id, body, visibility) values
 ('10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000a1','friends only','friends'),
 ('10000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-0000000000a1','public','public'),
 ('10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000a1','only me','only_me');

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated"}',true);
select 'friend B sees' as who, array_agg(body order by body) from public.posts;
select 'B feed' as who, array_agg(body order by body) from public.home_feed(now() + interval '1 second');
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}',true);
select 'stranger C sees' as who, array_agg(body order by body) from public.posts;
-- C tries to scrap A (friends-only default) -> should fail
savepoint s1;
insert into public.scraps (profile_id, author_id, body) values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000c3','hi');
rollback to s1;
-- C tries to impersonate A
savepoint s2;
insert into public.posts (author_id, body) values ('00000000-0000-0000-0000-0000000000a1','fake');
rollback to s2;
-- C tries to accept a request on someone else's behalf
savepoint s3;
update public.friendships set status='accepted' where true;
select 'C updated rows', count(*) from public.friendships where requester_id='00000000-0000-0000-0000-0000000000c3';
rollback to s3;
-- C blocks A, then A can't see C's profile
insert into public.blocks values ('00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-0000000000a1',now());
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}',true);
select 'A sees C profile', count(*) from public.profiles where id='00000000-0000-0000-0000-0000000000c3';
select 'A notifications', array_agg(kind) from public.notifications;
rollback;
