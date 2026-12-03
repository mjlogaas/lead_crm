# Phases 5-7: Search, Media Viewing, Admin, Go-live Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the WhatsApp Sales CRM: message search, media viewing, the full Admin area, and production hardening.

**Architecture:** Same as phases 0-4. Static Vite/React SPA on Netlify; all logic in Supabase (Postgres RPCs with RLS, Edge Functions using the service role, Storage bucket `media`). New read paths are `security invoker` RPCs; anything that touches Storage files or Auth goes through an Edge Function, because SQL deletes leave Storage files behind.

**Tech Stack:** React 19, react-router-dom 7, supabase-js 2, Postgres (project `lxvgxygtifjqbnwgvasw`), Deno Edge Functions, pg_cron + pg_net, oxlint, TypeScript.

**Spec:** [build-phases.md](../../build-phases.md) sections 2 (phases 5-7) and 3; flows [04](../../flows-04-search.md), [05](../../flows-05-media.md), [06](../../flows-06-admin.md). Overview: [overview-plan.md](../../overview-plan.md).

**Precondition:** Phase 4 (pipeline, `20261203073635_phase4_pipeline.sql`, `src/leads/`, `src/pages/Pipeline.tsx`) is committed. It is uncommitted at the time of writing. Do not start before it is.

## Global Constraints

- Migrations: `supabase/migrations/YYYYMMDDHHMMSS_phaseN_<name>.sql`; apply with the Supabase MCP `apply_migration` (or `supabase db push`). Never edit a migration that is already applied; add a new one.
- Public RPCs: `language sql|plpgsql`, `security invoker`, `set search_path = ''`, fully qualified names, `revoke execute ... from public, anon; grant execute ... to authenticated`. RLS helpers are `private.is_active()` and `private.is_admin()`, called as `(select private.is_admin())`.
- Edge Functions follow `supabase/functions/admin-users/index.ts`: CORS headers, `HttpError`, `requireAdmin`, service-role client, errors returned as `{ error: "<readable text>" }`.
- Storage: private bucket `media`, key `<conversation_id>/<media_id>`; staff read through signed URLs only (`createSignedUrl(key, 300)`). Never make the bucket public.
- No frontend test runner exists and none is added. Database logic gets a SQL test in `supabase/tests/` (one rolled-back transaction that raises on failure, as in `phase2_webhook_test.sql`). UI tasks are checked with `npm run build`, `npm run lint`, and the browser check named in the task.
- UI is English. Use existing styles: `src/styles/search.css` (`.sbar .results .res .snip .hit .skel .state`), `src/styles/admin.css` (`.adm .subnav .tbl .dlg .sheet .banner .warn-dot .st`), `src/styles/chat.css`. Existing patterns: `src/lib/supabase.ts` client, `useInbox()` from `src/inbox/InboxProvider.tsx`, `typeIcon`/`typeLabel` from `src/pages/Inbox.tsx`, icons from `src/components/icons.tsx`.
- Staff send text replies only. No templates, no staff media uploads.
- Commit after each task. Commit messages end with: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.

## My calls (change any of these before execution)

These settle the open items in build-phases section 3 and the flow files, so no task is blocked.

1. **Search matching:** whole words, no stemming (`'simple'` config). Typing "pric" will not find "price". Notes are not searched; staff and customer messages are.
2. **Search highlight:** the RPC marks matches with private-use characters ``/``, and the client splits on them. No HTML from customer text is ever rendered as HTML.
3. **Jump to a message:** the chat loads older pages until it finds the message (up to 20 pages, 1000 messages). Older matches than that open at the newest page.
4. **Media size cap:** 20 MB. Larger files are marked failed with `File too large` and get no Retry (Edge Function memory is limited; WhatsApp allows up to 100 MB for documents).
5. **Media Retry:** allowed for every failure except `File too large`. Retry waits for the next minute-sweep (up to about 2 minutes).
6. **Unsupported types** (sticker, location, contact, video): already stored as text type with label "Unsupported message type"; no change.
7. **Copy invite link: not built.** A generated invite link would let the admin set the invitee's password and sign in as them, which breaks "Admin never sees or sets a user's password" (flow 6.5). Invite email plus Resend invite covers delivery problems.
8. **Deactivating a user who owns leads:** the dialog asks the admin to pick another active agent or Unassigned. Not skippable.
9. **Retention choices:** Keep forever (default), 1 year (365), 2 years (730). Hard delete of messages and their media files older than the period; contacts, leads and notes stay. Purge runs daily.
10. **Delete chat:** hard delete of contact, conversation, messages, media files, lead, notes. Not logged.
11. **WhatsApp status:** "Problem" means an unprocessed webhook event older than 5 minutes that has an error. Silence is not flagged (a quiet night looks the same as a broken webhook). The business phone number is read from the latest webhook payload. The warning dot shows for admins only.
12. **Stage delete:** Won and Lost get no special protection; the last stage cannot be deleted.
13. **Purge and sweep endpoints are unauthenticated** (same as the existing `?sweep=1`). Purge only applies the retention the admin already set, so an extra call deletes nothing that was not already due.

## Review Focus

The spec implies these inputs; each line has a test in the task that owns the code.

1. Search text with `%`, `_`, quotes, `&`, `|`, `:` or only operators (`"`, `-`) must not error; it returns no rows or valid rows (Task 1).
2. Customer message containing `<script>` or `<mark>` shows as plain text in search results and chat (Task 2).
3. Two messages with the same `created_at`: keyset paging neither skips nor repeats one (Task 1).
4. Media row `pending` forever (webhook died) or `stored` with a missing file: bubble ends in "Media unavailable", never an endless spinner (Task 4).
5. Deleting a stage or user while another admin does the same, and demoting/deactivating the last admin (Tasks 6, 7).
6. Delete chat when the typed phone does not match, or the contact messages again afterwards (Task 9).
7. Disabled user with a still-valid token, and anonymous callers, calling every new RPC and Edge Function (Task 11).

---

## File Structure

| File | Responsibility |
|---|---|
| `supabase/migrations/..._phase5_search.sql` | `search_messages` RPC |
| `supabase/migrations/..._phase5_media.sql` | `retry_media` RPC |
| `supabase/migrations/..._phase6_admin.sql`, `..._phase6_whatsapp_status.sql`, `..._phase6_retention.sql` | stage RPCs; `whatsapp_status` RPC; purge cron job |
| `supabase/functions/whatsapp-webhook/index.ts` | modify: 20 MB cap |
| `supabase/functions/admin-users/index.ts` | modify: `reassign_to` on deactivate |
| `supabase/functions/admin-data/index.ts` | create: delete chat (admin) |
| `supabase/functions/purge-data/index.ts` | create: retention purge (cron) |
| `src/pages/Search.tsx` | search page |
| `src/lib/highlight.tsx` | render snippet with `<mark>` from marker characters |
| `src/media/useMedia.ts`, `src/media/MediaBubble.tsx`, `src/media/ImageViewer.tsx` | media loading and display |
| `src/pages/Chat.tsx` | modify: media bubbles, jump to message, delete chat |
| `src/admin/AdminLayout.tsx` | subnav + nested routes |
| `src/admin/UsersPage.tsx` (replaces `src/pages/AdminUsers.tsx`), `StagesPage.tsx`, `WhatsAppPage.tsx`, `DataPage.tsx`, `Dialog.tsx` | admin screens |
| `supabase/tests/phase5_search_test.sql`, `phase6_admin_test.sql`, `phase7_rls_test.sql` | SQL tests |
| `netlify.toml`, `docs/go-live-checklist.md` | hardening |

---

## Phase 5: Search and media viewing

### Task 1: `search_messages` RPC

**Files:**
- Create: `supabase/migrations/20261203090000_phase5_search.sql`
- Test: `supabase/tests/phase5_search_test.sql`

**Interfaces:**
- Produces: `public.search_messages(q text, cursor_at timestamptz default null, cursor_id uuid default null, page_size int default 30)` returning `(message_id uuid, conversation_id uuid, phone text, profile_name text, direction public.message_direction, created_at timestamptz, snippet text)`. Snippet marks matches with `` (start) and `` (end). Newest first; next page = last row's `created_at` and `message_id` as the cursor. Fewer than 2 characters after trim returns no rows.

- [ ] **Step 1: Write the failing test** in `phase5_search_test.sql`, one transaction like `phase2_webhook_test.sql`. Insert a contact, conversation and messages (one inbound "Is the red bag still available?", one outbound "Yes the red bag is available", two with an identical `created_at`, one containing `<script>alert(1)</script> bag`). Set `role authenticated` with an active-staff JWT claim. Assert:
  - `search_messages('red bag')` returns both red-bag messages, newest first, and the snippet contains ``.
  - Query `'a'` and `'  '` return 0 rows.
  - Queries `'%'`, `'"'`, `'-'`, `'bag & | :'`, `'_'` raise no error.
  - The two same-`created_at` messages each appear exactly once across `page_size => 1` pages followed with the cursor.
  - `<script>` text comes back verbatim (no escaping or tags added by the RPC).
  - As an anonymous or disabled user the RPC returns 0 rows.
- [ ] **Step 2: Run it** with MCP `execute_sql` (whole file as one statement). Expected: FAIL `function public.search_messages does not exist`.
- [ ] **Step 3: Implement** the migration: `security invoker` SQL/plpgsql function using `websearch_to_tsquery('simple', q)` against `messages.search` (GIN index exists), `ts_headline('simple', text, query, 'StartSel=, StopSel=, MaxFragments=1, MaxWords=20, MinWords=8')`, join `conversations` and `contacts`, order by `created_at desc, id desc`, keyset condition `(created_at, id) < (cursor_at, cursor_id)`, `limit page_size`. Clamp `page_size` to 1..50. Empty-result guard for `length(btrim(q)) < 2`. Standard revoke/grant.
- [ ] **Step 4: Apply the migration, re-run the test.** Expected: no exception.
- [ ] **Step 5: Commit** `feat: search_messages rpc`.

### Task 2: Search page

**Files:**
- Create: `src/pages/Search.tsx`, `src/lib/highlight.tsx`
- Modify: `src/App.tsx:59` (replace the `Placeholder` for `search`)

**Interfaces:**
- Consumes: `search_messages` (Task 1); `contactName` from `src/inbox/InboxProvider.tsx`; `clock`, `dateTime` from `src/lib/time.ts`.
- Produces: route `/search?q=<text>`; `Highlight({ text }: { text: string })` in `src/lib/highlight.tsx` returning React nodes with `<mark className="hit">` around text between `` and ``; result links to `/c/<conversation_id>?m=<message_id>` (consumed by Task 5).

- [ ] **Step 1: Implement `Highlight(text: string)`** as pure string splitting; never use `dangerouslySetInnerHTML`.
- [ ] **Step 2: Implement `Search` (default export).** Input autofocus, hint "Search messages", clear button (empty state "Type to search all chats."), query kept in the URL with `setSearchParams({ q }, { replace: true })`, 300 ms debounce, minimum 2 characters, skeleton rows while loading, results newest first with contact name or phone, snippet, date/time and a customer/staff label, "Load more" via the keyset cursor (infinite scroll is optional). States: none "No messages match '<text>'. Check the spelling or try fewer words."; error "Search failed. Try again." with a Retry button. Ignore responses for a query that is no longer current.
- [ ] **Step 3: Verify.** Run `npm run build` and `npm run lint` (both clean). Browser check on `npm run dev`: type a word from a real chat, see highlighted results; open a result; press Back and land on `/search?q=...` with results; clear the field; type a message containing `<b>x</b>` into a test chat and confirm it shows as plain text.
- [ ] **Step 4: Commit** `feat: search page`.

### Task 3: Cap media size and add `retry_media`

**Files:**
- Modify: `supabase/functions/whatsapp-webhook/index.ts:32-47` (`storeMedia`)
- Create: `supabase/migrations/20261203091000_phase5_media.sql`
- Test: `supabase/tests/phase5_media_test.sql`

**Interfaces:**
- Produces: `public.retry_media(media_id uuid) returns void`, `security definer`, active staff only, works only on rows with `status = 'failed'` and `error <> 'File too large'`; sets `status = 'pending'`, `error = null`, `created_at = now() - interval '2 minutes'` so the next sweep (which takes pending rows older than 60 s) retries it. Failed row with error exactly `File too large` is the non-retryable marker the UI checks.

- [ ] **Step 1: Write the failing test.** In a transaction: as active staff, `retry_media` on a failed row makes it pending; on a `File too large` row it changes nothing; as anonymous it raises or changes nothing.
- [ ] **Step 2: Run, expect FAIL** (function missing).
- [ ] **Step 3: Implement** the migration, with `set search_path = ''`, explicit `private.is_active()` check, revoke from `public, anon`, grant to `authenticated`.
- [ ] **Step 4: Edit `storeMedia`:** after the lookup, if `file_size > 20 * 1024 * 1024` mark `failed` with error `File too large` and return before downloading.
- [ ] **Step 5: Apply, re-run test** (Expected: pass). Deploy the function with MCP `deploy_edge_function` (keep the existing `verify_jwt` setting of the function, which must stay `false` for Meta).
- [ ] **Step 6: Commit** `feat: media size cap and retry_media`.

### Task 4: Media bubbles and image viewer

**Files:**
- Create: `src/media/useMedia.ts`, `src/media/MediaBubble.tsx`, `src/media/ImageViewer.tsx`
- Modify: `src/pages/Chat.tsx:13` (`COLS`), `:42-83` (`Bubble`), `src/inbox/InboxProvider.tsx:25` (`Message` type)

**Interfaces:**
- Consumes: `media` table (select allowed for active staff), `retry_media` (Task 3), Storage signed URLs.
- Produces:
  - `Message` gains `filename?: string | null`; `COLS` adds `filename:raw->document->>filename` (PostgREST JSON path alias, no migration).
  - `useMedia(messageId: string, enabled: boolean): { media: Media | null; state: 'loading' | 'ready' | 'failed' | 'gone'; retry: () => void; url: (key?: string) => Promise<string> }` where `Media = { id, status, mime_type, size, storage_key, error }`. It selects the media row, polls every 5 s while `pending` (stops after 5 minutes and reports `failed`), and `retry` calls `retry_media` then resumes polling. `url()` returns a 300 s signed URL.
  - `MediaBubble({ m, images, onOpenImage })`: image thumbnail with caption; audio player (one plays at a time, tracked by a module-level "current audio" ref); document card (name from `m.filename`, size, opens PDFs in a new tab, otherwise downloads and shows a "Download started" toast); failed state "Media unavailable" with "Retry" (hidden for `File too large`, replaced by "This file could not be saved from WhatsApp."); caption/time always shown. Unknown types keep today's "Unsupported message type" bubble.
  - `ImageViewer({ images: Message[]; index: number; onClose })`: full-screen, close button and Escape, left/right arrows and keyboard arrows, zoom by wheel or button, download link.

- [ ] **Step 1: Implement `useMedia`** per the interface. A `stored` row whose signed URL fails (file missing) yields `state: 'failed'`.
- [ ] **Step 2: Implement `MediaBubble`** and **`ImageViewer`** per the interface. Thumbnails load lazily; audio and documents fetch their URL only when tapped (flow 5.6). A failed load shows "Could not load. Tap to retry."
- [ ] **Step 3: Wire into `Chat.tsx`:** `Bubble` renders `MediaBubble` for `image`, `audio`, `document` types; `Chat` owns the viewer state and passes the chat's loaded image messages as `images`. Closing the viewer must not change thread scroll.
- [ ] **Step 4: Verify.** `npm run build` and `npm run lint` clean. Browser check with real or seeded media rows: image opens in the viewer and arrows move between images; voice note plays, starting a second stops the first; PDF opens in a new tab; a row set to `failed` shows "Media unavailable" and Retry; a `File too large` row shows the "could not be saved" text and no Retry; a `pending` row shows "Loading..." and later resolves.
- [ ] **Step 5: Commit** `feat: media bubbles and image viewer`.

### Task 5: Open a chat at a message

**Files:**
- Modify: `src/pages/Chat.tsx` (`Chat`, initial load effect at `:107-115`, `Bubble` wrapper)
- Modify: `src/styles/chat.css` (a `.msg.flash` highlight, about 2 s)

**Interfaces:**
- Consumes: URL `/c/:id?m=<message_id>` (Task 2).
- Produces: when `m` is present, `Chat` loads older pages until a message with that id is in `msgs` (max 20 pages, see My calls 3), then scrolls it into view (not to the bottom), flashes it, and removes `m` from the URL with `replace`. A message that is not found falls back to the newest page with no error.

- [ ] **Step 1: Implement** the jump: wrap each bubble in an element with `data-mid={m.id}`; reuse `fetchPage(conversationId, before)` (`Chat.tsx:24`) in a loop; set `atBottom.current = false` so the layout effect at `:118` does not force the bottom.
- [ ] **Step 2: Verify.** Build and lint clean. Browser: search for a word in a chat with more than 60 messages (seed extra rows with SQL if needed), open the result, see the older message centered and flashing; Back returns to the search with the query; a normal chat open still lands at the bottom.
- [ ] **Step 3: Commit** `feat: open chat at searched message`.

---

## Phase 6: Admin

### Task 6: Admin layout and Users page

**Files:**
- Create: `src/admin/AdminLayout.tsx`, `src/admin/Dialog.tsx`, `src/admin/UsersPage.tsx`
- Delete: `src/pages/AdminUsers.tsx` (its invite form moves into `UsersPage`)
- Modify: `src/App.tsx:60` (nested admin routes), `supabase/functions/admin-users/index.ts:107-116` (`deactivate`)
- Modify: `src/components/AppShell.tsx` only if the nav active state needs `/admin/*`

**Interfaces:**
- Produces: routes `/admin` (redirects to `/admin/users`), `/admin/users`, `/admin/stages`, `/admin/whatsapp`, `/admin/data`, all under `RequireAdmin`. `Dialog({ title, children, onClose })` accessible modal (focus trap not required; Escape closes; `role="dialog"`), reused by Tasks 7-9. `admin-users` `deactivate` accepts optional `reassign_to: string | null | undefined`: when the key is present it first sets `leads.owner_id` to that value (null = Unassigned) for leads owned by the user, then continues as today. Target must be an active agent when it is a uuid, otherwise `HttpError(400, 'Choose an active agent.')`. Role-change and last-admin rules stay as they are server-side.
- `UsersPage` actions per flow 6.1-6.5: table with Resend invite (invited), role select with confirm dialog text from flow 6.3, Deactivate with the reassign dialog (only asks when the user owns leads; count them with `leads` select), Reactivate, Send password reset (toast "Reset link sent."), error text from `{ error }` shown inline ("At least one admin is required." etc.). Mobile: rows as `.ucard` cards.

- [ ] **Step 1: Edit `deactivate`** in `admin-users` per the interface; deploy with MCP `deploy_edge_function`.
- [ ] **Step 2: Implement** `AdminLayout` (`.adm` sidebar `.subnav`, `Outlet`), `Dialog`, and `UsersPage`; route changes in `App.tsx`; delete the old page.
- [ ] **Step 3: Verify.** Build/lint clean. Browser with an admin and an agent account: agent gets "You do not have access." on `/admin/users`; admin invites, changes a role (confirm shown), demotes the only admin (error), deactivates an agent who owns leads (reassign dialog, leads moved, history shows the change), reactivates, sends reset. Check the mobile width.
- [ ] **Step 4: Commit** `feat: admin users page and nested admin routes`.

### Task 7: Pipeline stages admin

**Files:**
- Create: `supabase/migrations/20261203100000_phase6_admin.sql` (stage RPCs only), `src/admin/StagesPage.tsx`
- Test: `supabase/tests/phase6_admin_test.sql`

**Interfaces:**
- Produces: `public.reorder_stages(ids bigint[]) returns void` (admin only; sets `position` to 1..n by array order; raises unless `ids` is exactly the current set of stage ids). `public.delete_stage(stage bigint, move_to bigint default null) returns void` (admin only; raises `The last stage cannot be deleted.` when it is the only one; when the stage has leads requires `move_to` to be another existing stage and moves them, which the existing `leads_history` trigger logs; deletes the stage). Both `security invoker` with explicit `private.is_admin()` check, `set search_path = ''`. Rename and add use plain table calls (`pipeline_stages` update/insert policies are admin-only); add uses `position = max(position)+1`.
- `StagesPage`: list with lead counts (count from a `leads` select grouped client-side), inline rename (Enter saves; empty or duplicate name shows inline error from the unique violation), drag handle reorder on desktop and Move up/Move down buttons on mobile, Add stage, Delete with `Dialog` (confirm, or "n leads are in this stage. Move them to:" with a dropdown).

- [ ] **Step 1: Write the failing test** in `phase6_admin_test.sql`: as admin, `reorder_stages` with the reversed ids reverses positions; with a missing id raises; `delete_stage` on a stage with leads and no `move_to` raises; with `move_to` moves leads (and a `lead_events` row appears) and deletes; deleting the last remaining stage raises; as an agent both functions raise.
- [ ] **Step 2: Run, expect FAIL.**
- [ ] **Step 3: Implement the two functions**, standard revoke/grant, apply.
- [ ] **Step 4: Re-run the test.** Expected: pass.
- [ ] **Step 5: Implement `StagesPage`** per the interface.
- [ ] **Step 6: Verify.** Build/lint clean. Browser: rename to an existing name (inline error); reorder and see the Pipeline board columns follow after reload; delete a stage with leads and see them in the target stage.
- [ ] **Step 7: Commit** `feat: admin stages`.

### Task 8: WhatsApp status page and admin warning dot

**Files:**
- Create: `supabase/migrations/20261203101000_phase6_whatsapp_status.sql`, `src/admin/WhatsAppPage.tsx`
- Modify: `src/components/AppShell.tsx:121` (dot on the Admin nav item)
- Test: append to `supabase/tests/phase6_admin_test.sql`

**Interfaces:**
- Produces: `public.whatsapp_status() returns table (phone text, last_message_at timestamptz, last_webhook_at timestamptz, problem boolean, problem_since timestamptz, failing_events int)`; admin only (raises otherwise), `security invoker`. `phone` = `display_phone_number` from the newest `webhook_events.payload -> 'entry' -> 0 -> 'changes' -> 0 -> 'value' -> 'metadata'` that has one (null if none). `last_message_at` = newest inbound `messages.created_at`. `problem` = at least one event with `processed_at is null`, `error is not null` and `received_at < now() - interval '5 minutes'`; `problem_since` = the oldest such `received_at`.
- `WhatsAppPage`: read-only card (number, Connected/Problem, times via `dateTime`) and, when `problem`, a red `.banner` "Some messages could not be saved. Check the webhook logs in Supabase." with the start time. In `AppShell`, admins call `whatsapp_status()` on load and every 5 minutes and show `.warn-dot` on the Admin nav item when `problem`.

- [ ] **Step 1: Write the failing test:** insert two events (one fresh with error, one 10 minutes old with error and unprocessed): `problem` true and `problem_since` equals the old one; with only the fresh one `problem` false; as an agent raises.
- [ ] **Step 2: Run, expect FAIL. Step 3: Implement and apply. Step 4: Re-run, pass.**
- [ ] **Step 5: Implement the page and the dot.**
- [ ] **Step 6: Verify.** Build/lint clean. Browser: with no events, "Connected" and no dot; insert a failing old event with SQL, reload, see banner and dot, delete the event, dot clears within 5 minutes or on reload.
- [ ] **Step 7: Commit** `feat: whatsapp status page`.

### Task 9: Retention, purge and delete chat

**Files:**
- Create: `supabase/functions/admin-data/index.ts`, `supabase/functions/purge-data/index.ts`, `src/admin/DataPage.tsx`, migration `20261203102000_phase6_retention.sql`
- Modify: `src/pages/Chat.tsx` (admin-only Delete chat in the header, desktop and mobile)

**Interfaces:**
- Produces:
  - `admin-data` Edge Function, `POST { action: 'delete_chat', conversation_id: string, phone: string }`, admin only (same `requireAdmin` as `admin-users`). It looks up the conversation's contact; if `contact.phone !== phone` returns 400 `The phone number does not match.`; selects the chat's `media.storage_key` values, removes the files with the Storage API (`db.storage.from('media').remove(keys)`) in batches of 100, then deletes the `contacts` row (cascades conversation, messages, media, lead, notes). Returns `{ ok: true }`.
  - `purge-data` Edge Function, `POST`, no auth (My calls 13). Reads `settings.retention_days`; when null returns `ok`. Otherwise loops: select up to 500 `messages` with `created_at < now() - retention_days days` joined to their media keys, remove those files via the Storage API, delete those message rows; stops when none remain or after 20 loops.
  - Migration: `cron.schedule('purge-data', '30 3 * * *', ...)` posting to `.../functions/v1/purge-data` with `net.http_post` (same style as the `whatsapp-sweep` job in `20261203064333_phase2_webhook.sql`).
  - `DataPage`: retention select (Keep forever / 1 year / 2 years, writes `settings.retention_days` as null/365/730 with a one-line explanation "Messages and media older than this are deleted every night. Contacts and leads stay."), shows a confirm `Dialog` before changing from forever to a period. Chat header (admin only): "Delete chat" opens a `Dialog` listing what will be deleted and requiring the phone number typed exactly (with or without leading `+`), calls `admin-data`, toasts, navigates to `/`.

- [ ] **Step 1: Implement and deploy `admin-data`** (`verify_jwt` true; it checks admin itself). Verify with a bad phone (400) and as an agent token (403).
- [ ] **Step 2: Implement and deploy `purge-data`** (`verify_jwt` false). Verify: set retention to 1 and back-date a test message and its media row (SQL), call the function with `Invoke-WebRequest -Method Post`, confirm the row and the Storage file are gone and a newer message stays.
- [ ] **Step 3: Apply the cron migration.**
- [ ] **Step 4: Implement `DataPage` and the Delete chat UI.**
- [ ] **Step 5: Verify.** Build/lint clean. Browser: admin deletes a test chat (file gone from Storage, chat gone from inbox and search); the same contact messages again via a replayed payload and gets a new chat and lead; agent sees no Delete chat button and no Data page.
- [ ] **Step 6: Commit** `feat: retention, purge and delete chat`.

---

## Phase 7: Hardening and go-live

### Task 10: Security and performance advisors

**Files:**
- Modify: new migration `..._phase7_advisor_fixes.sql` only if findings need it

- [ ] **Step 1: Run** MCP `get_advisors` with type `security`, then `performance`.
- [ ] **Step 2: Fix every finding on tables and functions this project owns** (missing `search_path`, exposed functions, unindexed foreign keys, RLS initplan). Record any intentionally ignored finding (for example leaked-password protection, if Auth settings are the user's call) in `docs/go-live-checklist.md` with the reason.
- [ ] **Step 3: Re-run both advisors.** Expected: no findings, or only the recorded ones.
- [ ] **Step 4: Commit** `chore: advisor fixes`.

### Task 11: RLS and access tests

**Files:**
- Test: `supabase/tests/phase7_rls_test.sql`

- [ ] **Step 1: Write the test** (one rolled-back transaction; create `auth.users` and `profiles` rows for: active admin, active agent, disabled agent; switch with `set local role authenticated` plus `set local request.jwt.claims` for each, and `anon`). Assertions:
  - Admin: reads `webhook_events`, calls `whatsapp_status`, `reorder_stages`, `delete_stage`.
  - Active agent: reads messages, contacts, leads, media; cannot read `webhook_events`; `whatsapp_status`, `reorder_stages`, `delete_stage` raise; cannot delete a contact or a non-failed message; can update only `leads(stage_id, owner_id, lost_reason, updated_at)`.
  - Disabled agent and anon: every table returns 0 rows, `search_messages`, `inbox` return 0 rows, `retry_media` and all admin RPCs raise or do nothing.
- [ ] **Step 2: Run.** Expected: no exception. Fix the policy or function (new migration) for any failure.
- [ ] **Step 3: Check the Edge Functions by hand** with `Invoke-WebRequest`: `admin-users` and `admin-data` with no token (401), with an agent token (403), `whatsapp-webhook` POST with a missing or wrong `X-Hub-Signature-256` (401), GET with a wrong `hub.verify_token` (403).
- [ ] **Step 4: Commit** `test: rls and access checks`.

### Task 12: Netlify headers, backups, go-live checklist

**Files:**
- Modify: `netlify.toml`
- Create: `docs/go-live-checklist.md`

- [ ] **Step 1: Add headers** to `netlify.toml` under `[[headers]] for = "/*"`: `X-Content-Type-Options = "nosniff"`, `Referrer-Policy = "strict-origin-when-cross-origin"`, `Permissions-Policy = "camera=(), microphone=(), geolocation=()"`, and a `Content-Security-Policy` of `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob: https://lxvgxygtifjqbnwgvasw.supabase.co; media-src 'self' blob: https://lxvgxygtifjqbnwgvasw.supabase.co; connect-src 'self' https://lxvgxygtifjqbnwgvasw.supabase.co wss://lxvgxygtifjqbnwgvasw.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`. Keep the existing `/* /index.html 200` redirect.
- [ ] **Step 2: Verify headers do not break the app.** `npm run build`, `npm run preview`, open the browser console on sign-in, inbox, a media chat and search; Expected: no CSP violation messages. Fix the policy if one appears.
- [ ] **Step 3: Write `docs/go-live-checklist.md`** with the manual steps the user must do (these need accounts the plan cannot reach): confirm the Supabase plan's backup option (point-in-time recovery, or a scheduled `supabase db dump` and Storage copy) and run one restore test; set `WA_TOKEN`, `WA_APP_SECRET`, `WA_VERIFY_TOKEN`, `WA_PHONE_NUMBER_ID` as Edge Function secrets; confirm Supabase Auth Site URL and redirect allow list contain the production domain; set the Netlify custom domain and HTTPS; seed the first admin (create the Auth user in the dashboard, then insert the `profiles` row with role `admin`, status `active`); point the Meta webhook callback at `https://lxvgxygtifjqbnwgvasw.supabase.co/functions/v1/whatsapp-webhook` with the verify token; send a real WhatsApp message and confirm it appears, then reply from the CRM; onboard the team. Include the unresolved ignored advisor findings from Task 10.
- [ ] **Step 4: Commit** `chore: netlify headers and go-live checklist`.

---

## Self-review

- **Spec coverage:** Phase 5 search RPC, page, jump-to-message, back-to-results (Tasks 1, 2, 5); media bubbles, viewer, audio, document, failed/retry, unsupported (Tasks 3, 4). Phase 6 users (6), stages (7), WhatsApp status (8), retention and delete chat (9). Phase 7 advisors (10), RLS and webhook tests (11), headers, backups, domain, Meta cutover, first admin (12). Gaps by choice: "Copy invite link" (My calls 7); alert e-mails on webhook failures (replaced by the admin banner and dot, My calls 11); mobile-only search layout (the search page uses the normal shell on mobile).
- **Type consistency:** `search_messages` columns match the `Search.tsx` consumer; the `?m=` parameter is produced in Task 2 and consumed in Task 5; `retry_media` and the `File too large` marker are shared by Tasks 3 and 4; `Dialog` is defined in Task 6 and reused in 7 and 9.
- **Not verified here:** no step has been run. Supabase calls (advisors, deploy, `execute_sql`) need the Supabase MCP connected to project `lxvgxygtifjqbnwgvasw`. Remote verification of Meta, Netlify domain and backups is manual.
