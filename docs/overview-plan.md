# WhatsApp Sales CRM: Overview Plan

Status: draft for review. Date: 2026-12-02.
Items marked **(my call)** are my proposals, not decisions you made. Please correct them.

## 1. Goal and why

A CRM that receives messages from a WhatsApp Business number, keeps every chat, and lets a sales team turn chats into leads and follow them through a pipeline. Staff reply from inside the CRM.

Why: sales leads arrive through WhatsApp; today the chat lives only on a phone. The team needs one shared place with full history.

## 2. Goals, non-goals, anti-goals

**Goals (v1)**
- Receive and store every incoming message (text and media) from one WhatsApp Business number.
- Shared inbox: team members reply from the CRM.
- Each phone number becomes a lead/contact automatically.
- Pipeline stages with owner assignment.
- Full-text search across all chat history.
- Store media (images, voice notes, documents).
- Login with two roles: admin and agent.

**Non-goals (v1)**
- Multiple WhatsApp numbers.
- Broadcast/bulk campaigns.
- Automations, chatbots, reports/analytics.
- Mobile app.

**Anti-goals (failure even if it "works")**
- Using unofficial WhatsApp Web libraries (ban risk, breaks WhatsApp terms).
- Losing messages (webhook downtime, duplicates, expired media).

## 3. Users and roles

- Team of 4-15 people, one shared WhatsApp number.
- **Admin**: manages users, pipeline stages, settings.
- **Agent**: sees all chats and leads (you chose simple roles), replies, moves leads, adds notes.

## 4. Key constraints (WhatsApp Cloud API)

- Free-form replies only within 24 hours of the customer's last message. Outside that window, only pre-approved message templates.
- Templates need Meta approval.
- Meta charges per conversation/message category; costs depend on volume and country. Check current pricing.
- A Meta Business account, business verification, and a number not already on WhatsApp are required. Verification can take days.
- Webhooks are retried by Meta on failure, so duplicates must be handled.
- Media download URLs expire quickly; media must be fetched and stored promptly.
- Customer data: need opt-in/privacy handling and a retention policy (open question, section 10).

## 5. Approach

**Chosen: direct Meta WhatsApp Cloud API** (your decision). Meta webhook calls our backend; we send via Graph API.
- Pro: no middleman fees, full control.
- Con: we handle onboarding, templates, and webhook reliability ourselves.

**Rejected**
- Provider (Twilio, 360dialog): easier onboarding, but per-message markup and vendor lock-in.
- Unofficial library: violates terms, number can be banned.

## 6. Architecture (my call)

```
WhatsApp customer
      |
Meta Cloud API --webhook--> API server (verify signature, store raw payload, ack fast)
                                 |
                              job queue (process async, dedupe by WhatsApp message id)
                                 |
                  +--------------+---------------+
                  |                              |
             PostgreSQL                  Object storage (media)
        (contacts, messages, search)
                  |
             API + realtime (WebSocket/SSE)
                  |
              Web app (inbox, leads, pipeline)

Outbound: Web app -> API -> Graph API (send) -> status webhooks update message state
```

**Stack (my call):** TypeScript. Node + Fastify backend, Next.js frontend, PostgreSQL (full-text search via `tsvector`), S3-compatible storage for media, one VPS or container host. Chosen for being common, simple, and enough for 15 users.

## 7. Data model (draft)

- `users` (role: admin/agent)
- `contacts` (phone number, name, tags)
- `leads` (contact, stage, owner, created/updated)
- `pipeline_stages` (ordered, editable by admin)
- `conversations` (one per contact, last message time, 24h window expiry)
- `messages` (direction in/out, WhatsApp id unique, type, text, status, timestamp, raw payload)
- `media` (message, storage key, mime type, size)
- `notes` (lead, author, text)

## 8. Features by phase

**v1:** shared inbox with full history, reply, auto-create lead, pipeline with assignment, search, media storage, admin/agent login.

**Later (not committed):** template messages and follow-up reminders, broadcast, automations, reports, multiple numbers, assigned-only visibility.

## 9. Milestones

0. **Meta setup**: business account, verification, fresh number, app, access token, webhook URL. Start first; it has external delays.
1. **Receive and store**: webhook, signature check, dedupe, save messages and media.
2. **Inbox and reply**: login, conversation list, chat view, send, delivery status, realtime updates, 24h window handling.
3. **Leads and pipeline**: auto-create leads, stages, owner, notes.
4. **Search and media**: full-text search, media viewing.
5. **Hardening and deploy**: HTTPS, backups, monitoring, webhook retry tests, user onboarding.

## 10. Risks and open questions

- Business verification and template approval delays.
- Message pricing at your expected volume.
- Retention policy: how long to keep chats and media? Who may delete?
- Backups and recovery of chat history.
- Hosting location and budget (not yet discussed).
- History before go-live: Cloud API cannot import old chats from the phone; only messages after setup are kept.
- Product name, branding, language(s) of the UI (not yet discussed).

## 11. Next step

After you approve this overview, write a detailed implementation plan, starting with milestone 0 and 1.

Update 2026-12-03: platform is now Supabase + Netlify (replaces the stack in section 6). Phased build plan: [build-phases.md](build-phases.md).
