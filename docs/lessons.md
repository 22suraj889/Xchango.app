# Xchango lessons

## 2026-12-30 — XC-009 concurrent exchange requests

Separate availability reads and unconditional writes let simultaneous offers reserve the same items. Claim available items in a consistent ID order using conditional updates. Tie each claim to its exchange and release only that exchange's claims if creation fails. Accept or cancel only through a conditional transition from pending.

Run `node --test Server/tests/exchange-concurrency.test.js` with local MongoDB. Identical, overlapping and reversed offers must produce one pending exchange, two reserved items and one request notification. A failed insert must leave both items available. Concurrent acceptance must create only one chat.

## 2026-12-30 — Preserve exchange history when removing accepted listings

The two branches finalized acceptance differently. Keeping the old status update would retain accepted listings, while unconditional deletion could remove items reserved by another exchange. Check both owners and reservations, save both names in the pending-to-accepted transition and delete only the winning pair. Include legacy requests without stored names. Verify both names in history, unrelated items intact, one chat, and no deletion on a reservation mismatch.
