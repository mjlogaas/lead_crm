# Flows 05: Media

Roles: admin, agent. Back to [index](flows-00-index.md).
Media types in v1: images, voice notes, documents. Media is received from customers and stored by the system, so it stays available after WhatsApp links expire.

## 5.1 Media appears in the chat

**Trigger**: Customer sends media (see [flow 2.8](flows-02-inbox-chat.md)).
1. Placeholder bubble shows the type icon and "Loading...".
2. When storage finishes, the bubble shows:
   - Image: thumbnail with an optional caption.
   - Voice note: play button, waveform or progress bar, duration.
   - Document: file card with icon, file name, size.
3. Inbox preview shows an icon and label ("Photo", "Voice message", "Document") when there is no text.

**End state**: Media bubble ready to open.

## 5.2 View an image

**Trigger**: User taps an image thumbnail.
1. Full-screen viewer opens with the image, close button, and download button.
2. Pinch or scroll to zoom. If the chat has several images, left and right arrows (swipe on mobile) move between them.
3. User closes with the close button or Escape.

**End state**: Back in the chat at the same scroll position.

## 5.3 Play a voice note

**Trigger**: User taps play on a voice note.
1. Audio plays in the bubble with a moving progress bar and elapsed time.
2. User can pause and drag the bar to seek.
3. Starting another voice note stops the first.

**End state**: Playback paused or finished.

## 5.4 Open or download a document

**Trigger**: User taps a document card.
1. Browser downloads the file, or opens it in a new tab if it is a PDF.
2. A toast "Download started" shows for downloads.

**End state**: File saved or opened. The chat is unchanged.

## 5.5 Media cannot be loaded

**Trigger**: Storing the media failed, or the file is missing or too large.
1. Bubble shows "Media unavailable" with a warning icon.
2. If the system can retry, a "Retry" link appears. Retry shows "Loading..." again.
3. If it cannot, text says "This file could not be saved from WhatsApp."
4. The rest of the message (caption, time) still shows.

**End state**: User knows the file is missing. The message is never hidden.

## 5.6 Slow or offline loading

**Trigger**: User opens a chat on a slow connection.
1. Thumbnails show a placeholder until loaded.
2. Audio and documents load only when tapped.
3. Failure shows "Could not load. Tap to retry."

**End state**: Media loads when the connection returns.

## Open items

- Max file size and allowed types: not decided.
- Staff sending images or files: not in v1 goals. Not covered.
- Unsupported WhatsApp types (stickers, location, contact cards, video): how to show them is not decided. Suggested fallback: "Unsupported message type."
