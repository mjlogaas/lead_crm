# WhatsApp Sales CRM: Flow Index

Source: [overview-plan.md](overview-plan.md). Scope: v1 only. Target: responsive web (desktop and mobile browser), UI text in English.
Purpose: input for Claude Design. Each linked file holds step-by-step flows (Trigger, Steps, End state).

## Roles

- **Admin**: everything an agent can do, plus user management, pipeline stage editor, WhatsApp connection status, data retention and delete.
- **Agent**: sees all chats and leads, replies, moves leads, adds notes, reassigns owner.

## Flow files

| File | Area |
|---|---|
| [flows-01-auth.md](flows-01-auth.md) | Sign in, sign out, invite, password reset, session expiry |
| [flows-02-inbox-chat.md](flows-02-inbox-chat.md) | Inbox, unread alerts, chat, reply, send status, 24h window |
| [flows-03-leads-pipeline.md](flows-03-leads-pipeline.md) | Auto-created leads, round-robin owner, board and list views, notes |
| [flows-04-search.md](flows-04-search.md) | Full-text message search |
| [flows-05-media.md](flows-05-media.md) | Images, voice notes, documents |
| [flows-06-admin.md](flows-06-admin.md) | Users, stage editor, WhatsApp status, retention and delete |

## Global rules (apply to every flow)

- Customers use WhatsApp only. Staff use the web app only. Staff never see WhatsApp itself.
- A free-form reply is allowed only within 24 hours of the customer's last message. After that the composer is disabled with a notice. Templates are not in v1.
- Every phone number that messages in becomes one contact and one lead automatically.
- Default pipeline stages: New, Contacted, Qualified, Won, Lost. Admin can edit them.
- New leads are assigned to agents by round-robin.
- Alerts are in-app only: unread badges (inbox list and browser tab title) and an optional sound.
- Message history before go-live does not exist. Only messages after setup are shown.

## Shared layout conventions

- **Desktop**: left navigation (Inbox, Pipeline, Search, Admin for admins), main area, right detail panel in chat.
- **Mobile**: bottom tab bar with the same items. Chat opens full screen with a back button. Lead detail is a full screen or sheet.
- **Global header**: search entry, unread total, user menu (profile name, role, sign out).
- Admin-only items are hidden from agents, not just disabled.

## v1 goal coverage

| Overview goal | Flow file |
|---|---|
| Receive and store text and media | 02, 05 |
| Shared inbox with reply | 02 |
| Auto-create lead per phone number | 02, 03 |
| Pipeline stages with owner assignment | 03, 06 |
| Full-text search | 04 |
| Media storage and viewing | 05 |
| Login with admin and agent roles | 01, 06 |

## Open items (not decided yet, flagged in the flow files)

1. Round-robin: which agents are eligible, and what happens when there are none?
2. Can agents reassign leads, or only admins? Flows assume agents can.
3. Deleting a stage that still holds leads: where do the leads move?
4. Retention: default period, who may delete, soft or hard delete. Flows assume admin only.
5. Unread state: per user or shared across the team? Flows assume per user.
6. Contact name editing, duplicate or merged contacts.
7. Kanban board layout on mobile.
