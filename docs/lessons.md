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

## 2026-12-30 — XC-002 production configuration and identity

Development defaults and unrestricted origins also applied to deployment. Set production mode explicitly, require independent secrets and exact HTTPS origins, and share the origin policy across HTTP and socket handshakes. In security.test.js expect startup to reject missing or reused keys and requests from unapproved browser origins to return 403.

OTP proofs could cross purposes and Google email matching alone was insufficient. Bind each proof to purpose and account, require verified Google audience and subject, and disable mock delivery outside development. In security-auth.test.js expect wrong-purpose proofs to fail and production mock requests to return 503 without logging codes.

## 2026-12-30 — XC-002 session rotation

Independent client retries and non-atomic token replacement conflicted across sessions. Share one refresh per client session, conditionally replace only the presented digest, and clear local state even if logout is offline. Run security-session.test.js with local MongoDB. Two refreshes of the same token must yield one success and one rejection. A second device must still refresh after the first logs out.

## 2026-12-30 — XC-002 data boundaries

Returning full listing documents exposed pickup and contact details. Use the public allowlist for feed and detail, keep editing fields on the owner route, and omit private inputs from error responses and logs. In security.test.js expect coarse addresses and rounded distances on public results, full editing data on mine, and no echoed query or invalid JSON contents.

Typing notifications lacked a joined-room check. Require validated room membership and end socket transport when the access token expires. Verify no typing event before joining, then verify live chat, offline recovery and unread counts in chat-browser.cjs.

## 2026-12-30 — XC-002 frontend dependency alignment

The previous lockfile mixed Expo 54 and 58 and left nine npm findings. Align the Expo packages and Worklets with the installed SDK. Keep the Metro family together so asset loading uses its patched image reader. Recheck the scoped overrides when upgrading Expo. Use Node 22 or newer for the current tar dependency.

From Client, run npm ci, both full and production npm audits, npm ls --all and npx expo install --check. Expect zero findings and a consistent dependency tree. Export all three platforms and exercise the two-browser exchange and chat tests after restarting Metro. A successful export alone does not verify native devices.

## 2026-12-30 — XC-002 OTP delivery and signup feedback

The development-only store could not support production verification across server processes. Keep terminal codes local. In production, reserve one challenge per normalized destination, activate it only after a provider receipt, and consume its scoped digest atomically. Run otp-delivery.test.js and otp-state.test.js. Missing settings must return 503, failed delivery must leave no usable code, and concurrent verification must have only one winner.

Phone delivery failures were invisible on web with native alerts. Keep inline status and error text for both channels. Run signup-browser.cjs in both modes. Development must make zero outbound provider calls even when keys are set. A simulated MSG91 rejection must show a safe error, then a corrected number must allow signup and login. Verify actual receipt separately after credentials are configured.

## 2026-12-30 — XC-002 Google sign-in and profile recovery

Login and signup hardcoded the public ID separately and relied on native alerts for web failures. Keep one shared component and align the public Expo client ID with the server audience. With no ID, both screens must explain why Google is unavailable and keep password access. Check both real popups reach the intended Google sign-in page without treating that as completed consent.

Long provider names exceeded the username limit. Bound the generated stem and leave room for a random suffix. Never use the email address to link a different Google subject. Run google-auth.test.js for long and absent names, matching subject and conflicting email.

A stored phone number alone was treated as verified, while address-only profile recovery resubmitted a verified phone without proof. Require explicit verification on Google accounts, omit unchanged verified phone fields from address-only submissions and allow exit during setup. Run google-browser.cjs with a configured local web client to verify simulated consent, denial, OTP completion, reload, sign-out, conflict, return and address-only recovery.

## 2026-12-30 — XC-002 mobile and browser sessions

Android WebSockets add Origin, so classifying every Origin as a browser rejected native chat. Preserve the native client header through upgrades, require its explicit token and ignore cookies. Run native-session.cjs and web-session.test.js. A marked Android connection must authenticate with a token, and a cookie alone must fail.

Native logout could revoke an old refresh token while a replacement was being returned. Invalidate local state immediately and revoke late credentials without reading another account's saved token. In native-session.cjs delay the refresh response until logout. Expect no request replay, no saved credentials and no remaining refresh digest for the test session.

Browser tokens were readable from sessionStorage. Keep both in HttpOnly cookies, require trusted origins and a web header for mutations, and coordinate rotations across tabs. In session-browser.cjs expect legacy token cleanup, one rotation for two tabs, sign-out in both tabs and an independent device still able to refresh.

## 2026-12-30 — XC-002 Android chat composer

Android edge-to-edge navigation covered the message field. Tapping it could trigger Back. A bottom safe-area inset fixed the closed keyboard only. When the keyboard opens, subtract the overlap with the chat viewport, accounting for any system resize. Android measures window Y from the visible frame but reports keyboard Y from the screen. Include the measured top inset once to prevent partial clipping.

On Android 14, test three-button and gesture navigation. Tap the middle of the input, type with the software keyboard, send without dismissing it and verify the reply and Send button remain fully visible. Dismiss the keyboard and check navigation clearance again. Keep the chat open through access expiry and confirm the app restores messages received during reconnection without duplicates.

## 2026-12-30 — XC-002 interrupted native refresh

Dropping the response after rotation left Android holding the previous credential. An ordinary retry returned 401 and forced login. Save a fresh request ID bound to that credential in SecureStore before sending. Recover only the same operation within five minutes while its replacement remains active. Preserve the ID on logout during recovery. Do not log IDs or tokens.

Drop the connection before handling the refresh and again after committing a successful rotation. In each case expect one active session, a successful protected retry and chat reconnection. Block the retry, restart the app and restore connectivity within the window. Verify the missed message returns and logout leaves no usable replacement. Run refresh-recovery.test.js and native-session.cjs to check mismatched IDs, expiry, logout races and other devices.

## 2026-12-30 — XC-008 listing photos

The Android picker quality setting reduced JPEG bytes but kept full camera resolution. Resize new photos proportionally before Base64 encoding in both listing forms. Leave saved images untouched when editing.

Compare the same large photo through the old and new upload paths. Decode the stored JPEG and check for fewer bytes, a longest side of at most 1600 pixels and readable detail. Verify a small portrait keeps its dimensions, cancelling keeps the previews and editing preserves the bytes of existing images.

## 2026-12-30 — XC-013 signup retries

Signup offered an immediate repeat send during the server cooldown. Track a deadline per channel and destination, respect the API retry interval and keep verification available while waiting. A successful resend must clear the previous code.

Run signup-browser.cjs in development and simulated production. Advancing the browser clock alone must still produce a server 429. On Android, expire an email challenge and reject SMS in the isolated fixture. Expect a corrected number and a fresh email code after the cooldown to complete one signup.

## 2026-12-30 — XC-014 device connections

The phone setup instructions required editing the emulator address in source despite an existing API override. Use the session-only device launcher and derive chat from the same API URL. When multiple private adapters exist, choose the reachable adapter explicitly. Use Android USB reverse on untrusted Wi-Fi.

Run the launcher tests and repeat login and two-way chat on a custom port. After token expiry, expect one refresh, a new authenticated socket and one copy of the missed message. Confirm physical phone reachability separately from emulator results.

## 2026-12-30 — XC-005 exchange acceptance email

Accepting an exchange created a chat and an in-app alert but never emailed the requester. Queue delivery in the winning acceptance update, use the saved item names after listing deletion and check the verified requester before sending. Keep delivery updates out of seven-day history timestamps.

Run exchange-email.test.js and exchange-concurrency.test.js against local MongoDB. Replaying acceptance must yield one requester email. Simulate a lost provider receipt, restart the worker and expect an identical retry with one delivery key. Rejection and unverified accounts must send nothing.

## 2026-12-30 — XC-007 chat list and listing refresh

The chat list issued one unread query per conversation. Group incoming unseen messages by participant-visible chat ID, cast the sender comparison to ObjectId and map counts back in the original order. In chat-read.test.js expect one aggregation for six chats, zero for an empty list, and no counts for outgoing, seen or unrelated messages.

My Items fetched on mount and had a separate focus listener. Use a single focus effect and keep pull-to-refresh. Check one load when entering and after returning from Edit, plus one per manual refresh.

## 2026-12-30 — XC-007 Android photo selection

A diagnostic screenshot appeared before the intended large photo in Recent. Keep captures outside shared media and verify the selected thumbnail against the fixture before reporting size-specific results. A saved screenshot proves the listing flow only.

## 2026-12-30 — XC-006 Android notification pagination

The system navigation bar intercepted taps at the center of Load more because the list footer used fixed padding. Add the bottom safe-area inset to the list's end padding. With three-button navigation and more than 20 alerts, scroll to the end, verify the entire button sits above the system bar and tap its center. Page two must load without changing unread status.

## 2026-12-31 — XC-016 Android accessibility labels

The listing regression stopped on a visible Delete button because UIAutomator encoded its icon as a numeric XML reference. Decode decimal and hexadecimal references in accessibility attributes before matching labels. Run the Android suite twice and check that it selects Delete on the edited test item, confirms removal and reaches the exchange and chat checks.

## 2026-12-31 — XC-016 test entry points

The server's default npm test command still exited with a placeholder error despite existing suites. Keep the client and both server test directories in the default command. Run it from the repository root with npm --prefix Server test and verify that all three directories contribute tests. Run the browser and emulator commands separately with their local prerequisites.

## 2026-12-31 — XC-017 compact Android layouts

Fixed content and missing bottom insets left Sign Up and Request exchange under the navigation bar. Use scrollable forms and reserve the bottom safe area for actions. At 640 × 1136 and 300 dpi with three-button navigation, scroll to the end and check the full tap targets above the system bar.

Android could still overlay Login after scrolling with the keyboard open. Measure how much of the safe viewport the keyboard covers after any system resize. Focus Password, scroll and verify Login, Google and Sign Up all fit above the keyboard. Dismiss it and verify the viewport recovers. Check chat Send with the keyboard open too.

## 2026-12-31 — XC-017 distance filter

The distance field changed the active filter while typing, so Cancel kept the edited value. Keep a separate draft until Apply. In the browser listing test change 50 to 12, cancel and reopen to see 50. Zero must show feedback and applying 12 must update the filter.

## 2026-12-31 — XC-017 failed loads

A failed detail request could leave the user without a recovery action. Distinguish failed requests from empty results and provide Retry. Abort the first item request in the browser test, retry on the same page and verify the item opens and the exchange flow succeeds.

## 2026-12-31 — XC-018 interrupted list refresh

On Android, a failed refresh replaced previously loaded listings with a generic error. Render the warning and Retry alongside the last successful rows for the same view. In the Android regression, interrupt My Items, retry while offline and restore the connection. Blue Bicycle should remain visible and the warning should clear after recovery.

## 2026-12-31 — XC-018 pagination recovery

Home could load twice during startup and a failed next-page request restarted the list. Resolve location first and let focus own the initial read. Guard automatic and manual paging together and retain the failed page number. In the browser regression interrupt page two, retry and expect requests for pages 1, 2, 2 with each listing visible once.

## 2026-12-31 — XC-018 lost write responses

Chromium sent a second POST when the connection closed before response headers. A button guard alone left two listings or messages. Generate one UUID per user action and enforce uniqueness by owner or sender in MongoDB. Test five concurrent copies and disconnect both before headers and during the response body. Expect a single stored record and a single chat event. A fresh ID must still support an intentional repeat.

## 2026-12-31 — XC-018 private operation fields

A listing replay explicitly selected the stored fingerprint, so relying on the schema projection exposed it in the replay response. Remove both internal fields from the create result and only request operation IDs for author reconciliation. Keep the privacy test query mock aligned with the explicit selection. Verify that the fingerprint never appears in original or replay responses, and IDs are absent in public listings, peer history and socket events.
