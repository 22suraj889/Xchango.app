# Xchango lessons

## 2026-12-30 — XC-009 concurrent exchange requests

Separate availability reads and unconditional writes let simultaneous offers reserve the same items. Claim available items in a consistent ID order using conditional updates. Tie each claim to its exchange and release only that exchange's claims if creation fails. Accept or cancel only through a conditional transition from pending.

Run `node --test Server/tests/exchange-concurrency.test.js` with local MongoDB. Identical, overlapping and reversed offers must produce one pending exchange, two reserved items and one request notification. A failed insert must leave both items available. Concurrent acceptance must create only one chat.
