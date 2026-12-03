# Flows 01: Authentication

Roles: all users. Back to [index](flows-00-index.md).
Accounts are created by an admin only. There is no self sign-up.

## 1.1 Accept invite and set password

**Trigger**: User opens the invite link from the admin.
1. Page shows "Welcome, <name>" with email (read-only), password and confirm password fields.
2. User enters a password and confirms. Rules shown inline (minimum length).
3. User taps "Set password".
4. System saves the password and signs the user in.
- Invite link expired or already used: page shows "This invite link is no longer valid. Ask your admin for a new one."
- Passwords do not match or too weak: inline error, nothing saved.

**End state**: User is signed in and lands on the Inbox.

## 1.2 Sign in

**Trigger**: User opens the app while signed out.
1. Sign-in page: email, password, "Sign in" button, "Forgot password?" link.
2. User enters credentials and taps "Sign in".
3. System checks them and opens the Inbox.
- Wrong email or password: "Email or password is incorrect." Same message for both cases.
- Account deactivated: "This account is disabled. Contact your admin."
- Too many failed attempts: temporary lock message with wait time.

**End state**: User is on the Inbox. If the user opened a deep link first (a chat), they land there after sign in.

## 1.3 Forgot and reset password

**Trigger**: User taps "Forgot password?".
1. Page asks for email. User submits.
2. System always shows "If this email has an account, we sent a reset link." (no account disclosure).
3. User opens the emailed link. Page shows new password and confirm fields.
4. User submits. System saves it and signs the user in.
- Link expired or used: "This link is no longer valid." with a button to request a new one.

**End state**: Password changed, user signed in, old sessions ended.

## 1.4 Sign out

**Trigger**: User opens the user menu and taps "Sign out".
1. System ends the session and shows the sign-in page.

**End state**: Signed out. Back button does not reveal chats.

## 1.5 Session expiry or account disabled while signed in

**Trigger**: Session times out, or an admin deactivates the user.
1. Next action or page load fails authorization.
2. App shows "Your session ended. Please sign in again." and goes to sign in.
3. Unsent text in the composer is kept locally and restored after sign in, if the user is still active.

**End state**: User is on sign in. A deactivated user sees the disabled message after attempting to sign in.

## Open items

- Session length and "remember me": not decided.
- Password rules and whether 2-step verification is needed: not decided.
