# WhatsApp Sales CRM: Build Phases

Status: draft for review. Date: 2026-12-03.
Sources: [overview-plan.md](overview-plan.md), [flows-00-index.md](flows-00-index.md) and the linked flow files, and the Claude Design artifact "CRM Auth Flows" (screens named below).
Items marked **(my call)** are proposals, not decisions you made.

## 1. Platform

You chose **Supabase** (project `lxvgxygtifjqbnwgvasw`) and **Netlify**. This replaces the own-server stack in overview section 6.

| Overview | Now |
|---|---|
| Node + Fastify API | Supabase Edge Functions (webhook, send, admin actions) and Postgres RPC functions |
| Job queue | `webhook_events` table, `EdgeRuntime.waitUntil`, and a pg_cron sweeper for retries |
| PostgreSQL | Supabase Postgres, with row-level security (RLS) on every table |
| Login | Supabase Auth (email invite, password, reset) |
| WebSocket/SSE | Supabase Realtime (postgres_changes) |
| S3 storage | Supabase Storage, private bucket `media`, signed URLs |
| Next.js on VPS | Vite + React + TypeScript single-page app on Netlify **(my call)** |

**(my call)** The frontend is a static SPA: all backend logic lives in Supabase, so Netlify only serves files.
**(my call)** The WhatsApp webhook runs as a Supabase Edge Function, not a Netlify Function. It sits next to the database, shares one secret store, and is not limited by Netlify function timeouts during media download.

## 2. Phases

Each phase ends with a "Done when" check. Phase 0 starts at once because Meta verification has external delays.

### Phase 0: Accounts and setup

- **Meta**: Business account, business verification, fresh phone number, WhatsApp app, permanent system-user access token, app secret.
- **Supabase**: enable `pg_cron` and `pg_net`. Store secrets `WA_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN`, `WA_PHONE_NUMBER_ID` as Edge Function secrets.
- **Netlify**: site linked to the repo. Env vars `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (publishable key only; never the service role key).
- **Repo**: Vite React TS app, `supabase/` folder for migrations and functions, Supabase CLI for local development.
- **Design**: copy tokens from `ds/crextio/tokens.json` into CSS variables. Port `auth.css`, `chat.css`, `pipeline.css`, `search.css`, `admin.css`.

**Done when**: an empty app deploys on Netlify and reads from Supabase; the Meta test number exists.

### Phase 1: Schema, auth and app shell

- **Migration 1** (tables):
  - `profiles`: id (= auth user), name, role (admin/agent), status (invited/active/disabled), last_active.
  - `pipeline_stages`: name (unique), position. Seed New, Contacted, Qualified, Won, Lost.
  - `contacts`: phone (unique), profile name, tags.
  - `leads`: contact, stage, owner (nullable = Unassigned), lost reason, timestamps.
  - `lead_events`: stage and owner change history (who, from, to, when).
  - `conversations`: contact, last_message_at, last_inbound_at, window_expires_at.
  - `messages`: conversation, direction, `wa_message_id` UNIQUE, type, text, status, error, sender_id, raw jsonb, generated `tsvector` column with GIN index.
  - `media`: message, storage_key, mime type, size, status (pending/stored/failed).
  - `notes`: lead, author, text, timestamps.
  - `conversation_reads`: user, conversation, last_read_at (per-user unread).
  - `settings`: round-robin pointer, retention period, sound default.
  - `webhook_events`: raw payload, received_at, processed_at, error.
- **RLS**: active users read everything; writes checked per role; admin only for users, stages, settings and deletes. Helper SQL functions `is_admin()` and `is_active()`.
- **Edge Function `admin-users`** (admin only): invite (`inviteUserByEmail`), resend invite, change role (block demoting the last admin), deactivate (ban and end sessions), reactivate, send password reset.
- **Screens**: SignIn, SignInErrors, Invite, InviteInvalid, ForgotPassword, ForgotSent, ResetPassword, ResetInvalid, SessionEnded, SignOut, and their Mobile versions. App shell: left navigation (desktop), bottom tab bar (mobile), header with search, unread total and user menu, MobileNoAccess.
- **Flows**: [01 Auth](flows-01-auth.md).

**Done when**: an admin invites an agent, the agent sets a password and signs in, and the agent cannot open Admin pages.

### Phase 2: Receive and store (webhook)

- **Edge Function `whatsapp-webhook`**:
  - GET: answer Meta's verify challenge with `WA_VERIFY_TOKEN`.
  - POST: check `X-Hub-Signature-256` against the app secret. Reject a bad signature. Insert the raw payload into `webhook_events`. Return 200 fast. Process in `waitUntil`.
- **Processing** (one SQL function, one transaction):
  - Upsert contact by phone.
  - New contact: create lead in "New". Pick owner by round-robin with a row lock on the settings pointer; skip disabled users. No eligible user: lead stays Unassigned.
  - Insert message with `ON CONFLICT (wa_message_id) DO NOTHING`, so Meta retries never create duplicates.
  - Update conversation times and the 24-hour window.
  - Status events (sent, delivered, read, failed) update the outbound message.
- **Media**: insert a `media` row as pending, then fetch the Graph API media URL and upload to the `media` bucket at once (WhatsApp URLs expire). On failure, status is `failed` and can be retried.
- **pg_cron** every minute: reprocess unprocessed `webhook_events` and pending media.
- **Flows**: [02 Inbox and chat](flows-02-inbox-chat.md) 2.2, 2.3, 2.8; [03](flows-03-leads-pipeline.md) 3.1; [05 Media](flows-05-media.md) 5.1.

**Done when**: text, image, voice note, document and a duplicate delivery each land exactly once. Tests replay saved Meta payloads.

### Phase 3: Inbox and reply

- **Inbox**: sorted by last message, preview (icon and label for media), per-user unread badge, owner avatar, stage chip, "Assigned to you" tag. Tab title "(n) CRM". Optional sound.
- **Chat**: newest messages first with paging up, date separators, sender names on staff bubbles, "New message" pill when scrolled up, read marking on open.
- **Edge Function `send-message`**: check the 24-hour window on the server, call the Graph API, store the message as `sending`, then `sent` or `failed` with the reason. Status webhooks move it to delivered and read. Failed messages offer Retry and Delete.
- **Window closed**: composer disabled and banner shown; both update in real time when the customer writes again. Hint "You can reply until <date time>" while open.
- **Realtime**: subscribe to messages, conversations and leads. On drop, show "Reconnecting...", then refetch missed rows. Keep the composer draft in local storage (also restored after sign-in).
- **Screens**: Inbox, InboxEmpty, ChatLiveStates, ChatWindowClosed, MobileInbox, MobileChat, MobileChatClosed.
- **Flows**: [02 Inbox and chat](flows-02-inbox-chat.md).

**Done when**: two browsers see the same thread live; a reply reaches a real phone; a closed window blocks sending.

### Phase 4: Leads and pipeline

- **Board**: one column per stage with counts, drag and drop, "Moved to <stage>. Undo" toast, card returns on save failure.
- **List**: inline stage and owner dropdowns, sort by last message or created date.
- **Filter**: All, Mine, Unassigned, or a named agent. Board/List choice remembered per user.
- **Lead detail** (right panel on desktop, sheet on mobile): stage, owner, created date, notes (author edits/deletes own, admin deletes any), "Open chat", change history from `lead_events`.
- **Lost reason** prompt (optional, can be skipped).
- **Screens**: PipelineBoard, PipelineList, BoardStates, LeadDetail, LostReason, MobileBoard, MobileList, MobileLeadDetail, MobileStagePicker.
- **Flows**: [03 Leads and pipeline](flows-03-leads-pipeline.md).

**Done when**: stage and owner changes show live for all users and appear in the history.

### Phase 5: Search and media viewing

- **Search RPC** `search_messages(q, cursor)`: `websearch_to_tsquery('simple', q)`, `ts_headline` snippets, newest first, keyset paging. Minimum 2 characters, debounced input.
- Tapping a result opens the chat at that message with a short highlight. Back returns to the same query and results.
- **Media bubbles** via short-lived signed URLs:
  - Image: thumbnail, full-screen viewer with zoom, previous/next, download.
  - Voice note: player with seek; starting one stops another.
  - Document: download, or open in a new tab if PDF.
  - Failed: "Media unavailable" with Retry. Unknown types: "Unsupported message type".
- **Screens**: SearchResults, SearchStates, SearchOpenedChat, MediaStates, ImageViewer, MobileSearch, MobileSearchEmpty, MobileSearchNone, MobileSearchChat, MobileImageViewer.
- **Flows**: [04 Search](flows-04-search.md), [05 Media](flows-05-media.md).

**Done when**: search finds customer and staff messages; images, voice notes and documents all open.

### Phase 6: Admin

- **Users**: table, add user, role change with confirm, deactivate with lead reassignment, reactivate, send reset.
- **Pipeline stages**: rename, reorder (drag on desktop, Move up/down on mobile), add, delete with a "move leads to" target. Names unique and not empty; at least one stage kept.
- **WhatsApp status**: phone number, last received message, last webhook, problem banner derived from `webhook_events` errors and age.
- **Data and retention**: retention setting with a pg_cron purge job. Delete chat: admin types the phone number to confirm; deletes messages, media files, lead and notes.
- **Screens**: AdminUsers, UserDialogs, AdminStages, StageDialogs, AdminWhatsApp, AdminRetention, DeleteChat, MobileAdminUsers, MobileAdminStages, MobileAdminWhatsApp.
- **Flows**: [06 Admin](flows-06-admin.md).

**Done when**: every admin flow works, and an agent account sees none of it.

### Phase 7: Hardening and go-live

- Supabase security and performance advisors clean. RLS tests for admin, agent, disabled user and anonymous.
- Webhook tests: bad signature, duplicates, out-of-order status events, Meta retries.
- Backups: Supabase point-in-time recovery or a daily dump. Alerts on webhook failures.
- Netlify: custom domain, HTTPS, SPA redirect `/* /index.html 200`, security headers.
- Point the Meta webhook at the production URL, seed the first admin, onboard the team.

**Done when**: real customer messages flow in production and the team works from the CRM.

## 3. Decisions needed

These come from the flow files' open items. Each blocks the phase shown.

1. Round-robin eligibility: agents only, or admins too? (Phase 2)
2. Max media size and allowed types. (Phase 2)
3. Session length, password rules, two-step verification. (Phase 1)
4. Lost reason field: yes or no. (Phase 4)
5. On deactivation: ask to reassign leads, or auto-unassign? (Phase 6)
6. Retention: default period, and hard or soft delete. Assumed: Keep forever, hard delete. (Phase 6)

## 4. Assumptions kept from the flows

- Unread state is per user.
- Agents can reassign leads.
- Staff send text replies only; no templates in v1.
- UI in English.
