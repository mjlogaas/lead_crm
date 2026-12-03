# Flows 06: Admin

Roles: admin only. Agents do not see the Admin menu; opening an admin URL shows "You do not have access." Back to [index](flows-00-index.md).
Admin screens: Users, Pipeline stages, WhatsApp connection, Data and retention.

## 6.1 Users: view list

**Trigger**: Admin opens Admin > Users.
1. Table: name, email, role (Admin or Agent), status (Invited, Active, Disabled), last active.
2. Button "Add user" at the top.
- Mobile: rows as cards.

**End state**: Admin sees every user.

## 6.2 Add a user

**Trigger**: Admin taps "Add user".
1. Form: name, email, role.
2. Admin taps "Send invite". System creates the user with status "Invited" and emails the invite link (flow [1.1](flows-01-auth.md)).
3. Toast: "Invite sent to <email>." The dialog also offers "Copy invite link" in case the email does not arrive.
- Email already in use: inline error.
- Invite not accepted: row stays "Invited" with "Resend invite".

**End state**: User exists in Invited state.

## 6.3 Change a user's role

**Trigger**: Admin opens a user row and changes the role.
1. A confirm dialog states what changes ("<name> will gain access to Admin settings" or "will lose...").
2. Admin confirms. The change applies at once.
- The last remaining admin cannot be demoted: "At least one admin is required."

**End state**: Role updated.

## 6.4 Deactivate and reactivate a user

**Trigger**: Admin taps "Deactivate" on a user.
1. Confirm dialog: "<name> will be signed out and cannot sign in. Their chats and leads stay in the CRM."
2. Admin confirms. The user is signed out ([flow 1.5](flows-01-auth.md)).
3. Leads owned by this user: dialog asks to reassign them to another agent or set Unassigned. (Not confirmed: ask or auto-unassign.)
4. Disabled users are skipped by round-robin.
5. "Reactivate" restores access.
- Admin cannot deactivate themselves if they are the last admin.

**End state**: User is disabled; no data is lost.

## 6.5 Reset a user's password

**Trigger**: Admin taps "Send password reset" on a user.
1. System emails a reset link to the user ([flow 1.3](flows-01-auth.md)).
2. Toast: "Reset link sent."
- Admin never sees or sets a user's password.

**End state**: User resets on their own.

## 6.6 Pipeline stages: view and edit

**Trigger**: Admin opens Admin > Pipeline stages.
1. List of stages in order: New, Contacted, Qualified, Won, Lost, each with its lead count, a drag handle, a rename control and a delete control.
2. **Rename**: click the name, edit, press Enter. Saved at once.
3. **Reorder**: drag a stage to a new position. Board columns follow the new order.
4. **Add**: "Add stage" opens an inline name field; the new stage appears at the end.
5. **Delete**: see 6.7.
- Stage names must be unique and not empty.
- Mobile: reorder through "Move up" and "Move down" buttons.

**End state**: Stages updated for everyone.

## 6.7 Delete a stage

**Trigger**: Admin taps delete on a stage.
1. If it has no leads: confirm dialog, then removed.
2. If it has leads: dialog says "n leads are in this stage. Move them to:" with a stage dropdown. Admin picks and confirms.
3. Leads move, then the stage is removed.
- The last stage cannot be deleted. Stages for won and lost are not specially protected in v1 (open item).

**End state**: Stage removed, no lead without a stage.

## 6.8 WhatsApp connection status

**Trigger**: Admin opens Admin > WhatsApp.
1. Read-only card shows the business phone number, connection status (Connected, Problem), time of the last received message and the last webhook check.
2. If there is a problem, a red banner states what is wrong in plain words (for example "Messages are not arriving. Check the Meta webhook settings") and shows the time it started.
3. Admin cannot edit the connection here. Setup is done outside the app.
- Staff outside Admin see a small warning dot in the header if the connection has a problem. (Not confirmed.)

**End state**: Admin knows if messages are flowing.

## 6.9 Data retention and delete

**Trigger**: Admin opens Admin > Data and retention.
1. **Retention setting**: choose how long chats and media are kept (for example Keep forever, 1 year, 2 years). The default is Keep forever. A line explains what happens when the period ends.
2. **Delete a chat**: from a chat's menu, admin taps "Delete chat". The dialog lists what will be deleted (messages, media, lead, notes) and says it cannot be undone. Admin types the contact's phone number to confirm.
3. System deletes it. A toast confirms. The chat leaves the inbox and search.
4. Agents have no delete option.
- A deleted contact who messages again starts a new chat and lead.

**End state**: Data kept or removed per the admin's choice.

## Open items

- Retention periods, soft or hard delete, whether deletion is logged: not decided (overview plan lists this as an open question).
- Reassign owned leads on deactivation: ask admin or auto-unassign.
- Stage delete target and protection of Won and Lost stages.
- Whether non-admin staff see the connection warning dot.
