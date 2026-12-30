# Xchango lessons

## 2026-12-30 — XC-009 concurrent exchange requests

Separate availability reads and unconditional writes let simultaneous offers reserve the same items. Claim available items in a consistent ID order using conditional updates. Tie each claim to its exchange and release only that exchange's claims if creation fails. Accept or cancel only through a conditional transition from pending.

Run `node --test Server/tests/exchange-concurrency.test.js` with local MongoDB. Identical, overlapping and reversed offers must produce one pending exchange, two reserved items and one request notification. A failed insert must leave both items available. Concurrent acceptance must create only one chat.

## 2026-12-30 — Preserve exchange history when removing accepted listings

The two branches finalized acceptance differently. Keeping the old status update would retain accepted listings, while unconditional deletion could remove items reserved by another exchange. Check both owners and reservations, save both names in the pending-to-accepted transition and delete only the winning pair. Include legacy requests without stored names. Verify both names in history, unrelated items intact, one chat, and no deletion on a reservation mismatch.

## 2026-12-30 — XC-011 reconnect recovery

Rejoining a Socket.IO room restored live delivery but skipped messages sent during disconnection. Sync persisted history after the room join, page back to the last completed sync, and merge by ID with a stable timestamp and ID order. In `Server/tests/chat-browser.cjs`, confirm missed and live messages appear once in sequence and a 105-message gap clears across pages.

## 2026-12-30 — XC-012 unread counts

Only the initial history load marked messages seen. A blanket receipt could also clear later arrivals. Acknowledge received incoming IDs while the chat is focused and foregrounded. Scope updates to the participant, conversation and sender. Run `node --test Server/tests/chat-read.test.js` and the browser check. Both counts should stay at one for a message received on Home and return to zero on reopening. In the browser test, select visible drawer entries to avoid matching hidden stack headings.
