# Flows 03: Leads and Pipeline

Roles: admin, agent. Back to [index](flows-00-index.md).
Stage editing is admin only (see [flows-06](flows-06-admin.md)). Default stages: New, Contacted, Qualified, Won, Lost.

## 3.1 Lead is created automatically

**Trigger**: A new phone number sends its first message.
1. System creates a contact and a lead in stage "New".
2. Round-robin picks the next eligible agent as owner. The assigned agent sees the "Assigned to you" tag and an unread badge.
3. No staff action is needed.
- No eligible agent: lead stays "Unassigned" and shows in an "Unassigned" filter. Admin sees a notice on the board.
- Returning number with an existing lead: no new lead; the message joins the existing chat.

**End state**: Lead exists with stage and owner (or unassigned).

## 3.2 Open the pipeline (board view)

**Trigger**: User taps Pipeline.
1. Board shows one column per stage, in order, with the lead count per column.
2. Each card: contact name or phone, last message preview, time since last message, owner avatar, unread dot.
3. A view toggle at the top right switches between "Board" and "List". The choice is remembered per user.
4. User taps a card to open the lead detail (3.5).
- Empty column: "No leads in this stage."
- Mobile: columns scroll horizontally, one column nearly full width; a stage tab strip at the top jumps between columns. Layout still open (see index).

**End state**: User sees all leads by stage.

## 3.3 Move a lead (board, drag and drop)

**Trigger**: User drags a card to another column.
1. Card follows the pointer; valid columns highlight.
2. User drops it. Card appears in the new column at once.
3. System saves the change. A short toast reads "Moved to <stage>. Undo".
- Save fails: card jumps back and a toast says "Could not move lead. Try again."
- Mobile or no drag: user opens the card and picks a stage in 3.5 instead.

**End state**: Lead has the new stage; the change shows to all users in real time.

## 3.4 List view

**Trigger**: User switches the toggle to "List".
1. Table columns: name, phone, stage (dropdown), owner (dropdown), last message time, created date.
2. User changes the stage through the dropdown in the row. System saves and shows a toast.
3. User taps the row elsewhere to open the lead detail.
4. Header sorting by last message time (default, newest first) and created date.
- Mobile: rows become stacked cards with the same fields.

**End state**: Stage and owner editable inline.

## 3.5 Lead detail

**Trigger**: User opens a lead from the board, list, inbox right panel, or search.
1. Shows contact name, phone, stage dropdown, owner dropdown, created date, notes list, link "Open chat".
2. User can change stage and owner here (3.3, 3.6).
3. Closing returns to the previous screen.
- Desktop in chat: this is the right panel. Mobile: full screen or sheet.

**End state**: User sees and edits the lead.

## 3.6 Reassign owner

**Trigger**: User opens the owner dropdown on a lead.
1. Dropdown lists active agents and admins, plus "Unassigned".
2. User picks a person. System saves it.
3. The new owner sees an unread badge on the chat and "Assigned to you".
- Round-robin is for new leads only. Manual changes do not move the round-robin pointer.

**End state**: Owner updated; history shows who changed it.

## 3.7 Add a note

**Trigger**: User taps "Add note" on the lead detail.
1. A text area opens. User types and taps "Save".
2. Note appears at the top of the notes list with author name and time.
3. Author can edit or delete their own note. Admin can delete any note.
- Empty note: Save disabled.
- Notes are internal and never sent to the customer.

**End state**: Note stored on the lead.

## 3.8 Mark Won or Lost

**Trigger**: User moves a lead to "Won" or "Lost".
1. Same as 3.3 or 3.4.
2. Optional: a prompt asks for a short reason for "Lost". User can skip. (Not confirmed: reason field.)
3. The lead stays visible in its column. Chat remains open to replies within the 24-hour window.
4. A new message from a Won or Lost customer does not change the stage in v1.

**End state**: Lead is closed in the pipeline, history kept.

## 3.9 Filter the pipeline

**Trigger**: User uses the filter bar above the board or list.
1. Filter by owner: "All", "Mine", "Unassigned", or a named agent.
2. Board and list update at once. Filter choice persists for the session.

**End state**: Only matching leads shown. (Stage, date and text filters are not in v1.)

## Open items

- Round-robin eligibility and the no-agent case (3.1).
- Whether agents may reassign (assumed yes, 3.6).
- Reason field on Lost (3.8).
- Mobile Kanban layout (3.2).
- Duplicate leads or merged contacts: not decided.
