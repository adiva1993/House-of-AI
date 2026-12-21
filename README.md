# SocialBird

**Share · Connect · Discover.** A modern, Orkut-style social network with a premium animated
look: friends, scrapbooks, posts with photos, videos and feelings, reactions, comments and shares.

This repository holds Phase 1 (the core MVP) of the [SocialBird plan](https://claude.ai/artifact/XUN6a7dnHUaPpCd19AtnCh).

## What's in Phase 1

- Email sign-up and sign-in, Google sign-in, username setup
- Profiles with cover, photo, bio, about, interests, city, country, relationship status and birthday,
  each with its own privacy setting; private profiles
- Friends (requests, accept, decline, unfriend), follows and "people you may know"
- Scrapbook on every profile, with a "who can scrap me" setting
- Posts with text, up to 10 photos or one video, a feeling, a place and who can see it
- Six reactions with an animated picker, threaded comments, shares with your own words
- Notifications for requests, scraps, reactions, comments, replies and shares
- Block, mute and report, plus a basic text safety filter
- Messenger: one-to-one chats with text, photos, videos, voice messages, documents and any
  other file (up to 10 files of 50 MB each per message), live delivery, typing and "Seen"
  indicators, unread badges, unsend, drag and drop or paste to attach, and a "who can
  message you" setting. Chat files are kept in a private bucket that only the two people
  in the chat can read.
- Dark navy, glass and gradient design from the logo, with spring animations
  (respects the device's "reduce motion" setting) and a mobile tab bar

## Tech

Next.js 16 (App Router, TypeScript), Tailwind CSS 4, Motion, lucide icons, and Supabase
(Postgres with row-level security, Auth and Storage).

## Run it locally

You need Node 20+ and Docker.

```bash
npm install
npx supabase start          # starts a local Supabase and applies supabase/migrations
cp .env.example .env.local  # paste the API URL and publishable key that `supabase start` printed
npm run dev                 # http://localhost:3000
```

Local sign-up needs no email confirmation. Emails sent by local Supabase are visible in Mailpit
(the URL is printed by `supabase start`).

To check the database privacy rules:

```bash
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/tests/rls_smoke.sql
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/tests/messenger_smoke.sql
```

## Deploy

1. Create a free project at [supabase.com](https://supabase.com).
2. `npx supabase link --project-ref <your-project-ref>` then `npx supabase db push` to create the tables.
3. In Supabase, Authentication > URL configuration: set the Site URL to your domain and add
   `https://<your-domain>/auth/callback` and `https://<your-domain>/auth/confirm` as redirect URLs.
4. Optional: enable Google under Authentication > Providers.
5. Import this repository on [Vercel](https://vercel.com) and set `NEXT_PUBLIC_SUPABASE_URL`
   and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.

## Project layout

```
src/app/(auth)        sign-in and sign-up
src/app/(app)         signed-in pages: home, messages, profile, post, friends, notifications, settings
src/app/actions       server actions (posts, social graph, profile, auth)
src/components        UI: post card, composer, comments, scrapbook, nav
src/components/chat   messenger: chat list, chat room, message bubbles, file uploads
src/lib               Supabase clients, data access, constants, safety filter
supabase/migrations   database schema and row-level security
```
