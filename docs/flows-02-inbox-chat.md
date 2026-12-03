# Flows 02: Inbox and Chat

Roles: admin, agent. Back to [index](flows-00-index.md).
One chat per contact. All staff see all chats.

## 2.1 View the inbox

**Trigger**: User signs in or taps Inbox.
1. List of chats sorted by latest message, newest first.
2. Each row: contact name (or phone number if unknown), last message preview, time, unread badge, owner avatar, stage chip.
3. Header shows total unread count. Browser tab title shows "(n) CRM" when n is above 0.
4. User taps a row to open the chat.
- Empty state: "No chats yet. Messages sent to your WhatsApp number will appear here."
- Desktop: list on the left, chat in the middle, lead detail on the right. Mobile: list only, chat opens full screen.

**End state**: User sees the full chat list.

## 2.2 Receive a new message (existing contact)

**Trigger**: Customer sends a WhatsApp message.
1. System stores the message and shows it in real time, with no refresh.
2. Inbox row moves to the top, preview updates, unread badge increases for each user who has not opened it.
3. Tab title count updates. If sound is on, a short sound plays.
4. If the chat is open for a user, the message appears at the bottom and is marked read for that user. If the user scrolled up, a "New message" pill appears instead of jumping.
- Duplicate delivery from WhatsApp: shown once only.

**End state**: Message visible in the chat, unread state correct.

## 2.3 Receive a message from a new number

**Trigger**: A phone number with no contact sends a message.
1. System creates a contact (phone number, WhatsApp profile name if provided) and a lead in stage "New". See [flow 3.1](flows-03-leads-pipeline.md).
2. New chat appears at the top of the inbox with the unread badge, same alerts as 2.2.
3. Lead owner is set by round-robin. The assigned agent sees a small "Assigned to you" tag on the row.

**End state**: New chat, contact and lead exist.

## 2.4 Open a chat

**Trigger**: User taps an inbox row, a search result or a lead link.
1. Chat shows header (name, phone, stage chip, owner), message thread oldest to newest, composer at the bottom.
2. Thread loads the newest messages first; scrolling up loads older ones with a spinner.
3. Unread badge for this user clears.
4. Bubbles: customer on the left, staff on the right with sender name. Date separators between days. Media shows as in [flows 05](flows-05-media.md).
5. Desktop: right panel shows lead detail. Mobile: header button "Lead" opens it as a sheet.

**End state**: Chat open, read.

## 2.5 Send a reply (within 24 hours)

**Trigger**: User types in the composer.
1. Composer shows a text field and a "Send" button. Send is disabled while empty.
2. User types and taps Send (or presses Enter on desktop; Shift+Enter adds a new line).
3. Message appears at once in the thread with status "Sending".
4. Status updates as WhatsApp reports: Sent, Delivered, Read.
5. Other staff viewing the chat see the message in real time with the sender's name.
- Composer shows a small hint: "You can reply until <date time>" (24 hours from the customer's last message).

**End state**: Message delivered or read, shown with timestamp.

## 2.6 Send fails

**Trigger**: WhatsApp rejects the message or the network fails.
1. Message status changes to "Failed" with a red marker and reason when known.
2. User taps the message and picks "Retry" or "Delete".
3. Retry sends it again with status "Sending". Delete removes the failed bubble only.

**End state**: Message sent, or removed. A failed message is never silently dropped.

## 2.7 Reply window closed (over 24 hours)

**Trigger**: User opens a chat where the customer's last message is older than 24 hours, or the window expires while the chat is open.
1. Composer is disabled.
2. A banner reads: "The 24-hour reply window has closed. You can reply once the customer messages you again."
3. User can still read the history, add notes and change the stage.
4. When the customer sends a new message, the banner disappears and the composer enables in real time.

**End state**: No outbound message is possible until the customer writes.

## 2.8 Customer sends media

**Trigger**: Customer sends an image, voice note or document.
1. Message appears with a placeholder bubble ("Loading image...").
2. Once stored, the placeholder becomes a thumbnail, audio player or file card. See [flows 05](flows-05-media.md).
3. Alerts and unread rules follow 2.2.

**End state**: Media message visible.

## 2.9 Two users in the same chat

**Trigger**: Two staff members open the same chat.
1. Both see new messages in real time.
2. Sent replies show the sender name so nobody doubles up.
3. No locking; v1 has no "typing" or "viewing" indicator.

**End state**: Shared, consistent thread.

## 2.10 Lost connection to the server

**Trigger**: Browser goes offline or realtime drops.
1. A banner shows "Reconnecting...". Composer stays usable but sends queue as "Sending".
2. On reconnect, the app loads missed messages and clears the banner.
3. Queued sends that fail show as "Failed" per 2.6.

**End state**: Thread up to date.

## Open items

- Unread: per user (assumed) or shared.
- Sound: where the toggle lives (user menu assumed) and default on or off.
- Contact name editing and merging duplicates: not decided.
- Sending media from staff: not in the v1 goals, so these flows cover text replies only. Confirm.
