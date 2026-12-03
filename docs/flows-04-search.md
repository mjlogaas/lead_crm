# Flows 04: Search

Roles: admin, agent. Back to [index](flows-00-index.md).
Scope in v1: message text across all chats. No filters, no contact-name search.

## 4.1 Search messages

**Trigger**: User taps the search icon or opens the Search item.
1. A search field opens with focus. Hint: "Search messages".
2. User types at least 2 characters. Results appear after a short pause.
3. Each result shows: contact name or phone, message snippet with matched words highlighted, date and time, and direction (customer or staff).
4. Results are sorted by newest first. More load as the user scrolls.
5. User taps a result.
6. The chat opens at that message and the message is briefly highlighted.
- Loading: skeleton rows.
- No results: "No messages match '<text>'. Check the spelling or try fewer words."
- Search error: "Search failed. Try again."
- Mobile: search opens full screen; back returns to the previous screen.

**End state**: User is at the matched message in the chat.

## 4.2 Return to results

**Trigger**: User presses back after opening a result.
1. App returns to the search with the query and results as left.

**End state**: User can open another result.

## 4.3 Clear search

**Trigger**: User taps the clear button.
1. Field empties and results disappear.
2. User can type a new query or close the search.

**End state**: Empty search state, with the hint "Type to search all chats."

## Open items

- Search by contact name or phone: not selected for v1.
- Match behavior (whole words or partial words) and language: not decided.
- Whether search includes staff-written messages and notes: flows assume messages from both sides, notes excluded.
