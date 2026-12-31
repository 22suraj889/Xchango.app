# Xchango Backend Setup Guide

## Quick Start

1. **Install Dependencies**
   ```bash
   cd Server
   npm install
   ```

2. **Configure Environment Variables**
   
   Create a `.env` file in the `Server` directory:
   ```env
   PORT=5000
   NODE_ENV=development
   MONGODB_URI=mongodb://localhost:27017/xchango
   ALLOWED_ORIGINS=http://localhost:8081,http://127.0.0.1:8081
   ```

3. **Start MongoDB**
   
   Make sure MongoDB is running on your system or use a cloud instance (MongoDB Atlas).

4. **Run the Server**
   ```bash
   npm start      # Development with auto-reload
   # or
   node server.js # Uses NODE_ENV from the runtime or Server/.env
   ```

## Important Notes

- Set `NODE_ENV=production` explicitly on the server. Supply `MONGODB_URI` and three independently generated secrets via the deployment secret manager. Generate at least 32 random bytes for each of `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `JWT_VERIFICATION_SECRET`. Never reuse development keys.
- Set `ALLOWED_ORIGINS` to comma-separated HTTPS web origins without paths or trailing slashes. HTTP and Socket.IO share this policy. Native clients can omit Origin. Private routes still require authentication.
- Terminate TLS at the deployment edge. Configure `EXPO_PUBLIC_API_URL` on the client with the full HTTPS API base ending in `/api`. Configure HTTPS geocoding and the provider key only on the server.
- Configure `GOOGLE_CLIENT_ID` for Google sign-in. Existing password accounts cannot be linked by matching email alone.
- Development OTPs appear only in the local server terminal, even if provider keys are present. Keep development servers private. Only production can send real messages.
- Existing web users sign in once after upgrading. Native clients keep SecureStore. Logout revokes the selected refresh token when online. Already issued access tokens remain valid until expiry.

## API Base URL

Once running, the API will be available at:
- `http://localhost:5000/api`

## Testing the API

You can test the health endpoint:
```bash
curl http://localhost:5000/health
```

## Next Steps

1. Set up Google OAuth credentials in Google Cloud Console
2. Configure both OTP channels and confirm delivery to approved test recipients before public signup.
3. Set up MongoDB indexes (some are auto-created, but verify)
4. Configure CORS for your mobile app domain in production
5. Set strong JWT secrets in production

## Google sign-in

1. Use a Google OAuth **Web application** client. For local web development, register `http://localhost:8081` as an authorized JavaScript origin and as the redirect URI used by the app. Open the app at this exact origin. Set matching HTTPS origins for deployment.
2. Set `GOOGLE_CLIENT_ID` on the server and `EXPO_PUBLIC_GOOGLE_CLIENT_ID` in `Client/.env.local` to the same **public client ID**. Set the public variable in the build environment for published bundles. Never put a client secret in Expo. Restart the API and Expo after configuration changes.
3. If the consent screen is in testing, use an approved test account. Check both login and signup. A new identity needs phone verification and an address. Returning users with a completed profile should see Home. An existing password account cannot be linked by email alone.
4. For local regression testing, use the same Playwright and MongoDB prerequisites as the signup checks below. Run `node --test Server/tests/google-auth.test.js` and `node Server/tests/google-browser.cjs` from the project root. The browser test intercepts Google requests, uses a disposable database and stubs verification and geocoding. Test real consent separately.

This setup covers web. Test native redirects and OAuth credentials with the appropriate Android and iOS development builds before release. See [Google token verification](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token) and [Expo Google authentication](https://docs.expo.dev/guides/google-authentication/).

## Production OTP delivery

Set these four variables in the **server** secret manager, in addition to the production settings above. Never put them in the Expo client, source control, or a shared spreadsheet.

| Variable | Required value |
| --- | --- |
| `RESEND_API_KEY` | Sending key for the verified sending domain |
| `OTP_EMAIL_FROM` | Sender on that domain, for example `Xchango <verify@example.com>` |
| `MSG91_AUTH_KEY` | MSG91 account auth key with OTP access |
| `MSG91_TEMPLATE_ID` | Approved MSG91 OTP template ID with the `##OTP##` variable |

1. [Verify your Resend domain](https://resend.com/docs/dashboard/domains/introduction) and authorize the sender for [transactional email](https://resend.com/docs/api-reference/emails/send-email).
2. Complete [MSG91 domestic registration](https://msg91.com/en/help/dlt-registration-in-india/dlt-faqs) and link the approved sender and [OTP template](https://docs.msg91.com/en/otp/sendotp). Configure a six-digit code with five-minute validity. The backend accepts Indian mobile numbers with ten digits, optionally prefixed by 91 or +91.
3. Restart the API with `NODE_ENV=production`. Missing settings keep OTP routes unavailable (503). Neither provider falls back to the terminal. A failed delivery request (502) or throttle (429) requires a later manual retry. Suppress outbound request URLs, bodies and headers in proxy and tracing logs because MSG91 uses query parameters for the code and destination.
4. With authorized recipients, verify that both messages actually arrive. Check that signup requires both proofs and that the new account can log in. Provider acceptance alone does not prove receipt.

Production stores keyed digests in MongoDB. A code expires after five minutes or five failed attempts. A successful verification consumes it. Wait 60 seconds between sends to the same destination, including after a failed send. A replacement code supersedes the previous one. Keep the same verification secret across API replicas.

### Local signup checks

From the project root, with a local MongoDB on port 27017 and Expo web on localhost port 8081, make Playwright and Chromium available as described in `Server/tests/chat-browser.cjs`. Run both modes against disposable databases.

```sh
node --test Server/tests/security-auth.test.js Server/tests/otp-delivery.test.js Server/tests/otp-state.test.js
node Server/tests/signup-browser.cjs
node Server/tests/signup-browser.cjs production
```

The production-mode browser test uses synthetic credentials, intercepted provider requests and stubbed geocoding. It temporarily allows the local Expo origin in the test process only.

## Exchange acceptance email

Production uses the existing `RESEND_API_KEY` and `OTP_EMAIL_FROM` settings. Configure both before accepting exchanges. SMS settings are independent. Development and test environments send no acceptance email. Exchanges accepted without the email settings are not queued for later delivery.

Only the winning acceptance queues mail. The server checks the requester's verified email address before sending a plain-text message with both item names. Rejections and repeated acceptance requests do not create a second message. Delivery runs separately from chat and in-app notifications.

The API checks pending work at startup and every 30 seconds. Temporary failures use delays of 1, 2, 4 and 8 minutes, with at most five attempts within 12 hours. Retries reuse the same [Resend idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys) for the exchange. A sent state means the provider acknowledged the request. It does not confirm inbox delivery.

Run `node --test Server/tests/exchange-email.test.js Server/tests/exchange-concurrency.test.js` from the repository root with local MongoDB. These tests simulate the provider. For a live check, use an approved test requester with a verified address, accept once as the owner and confirm one message in the requester's inbox after replaying the acceptance.

## Browser sessions

Deploy the API and website together on HTTPS under the same site, for example `app.example.com` and `api.example.com`. Use a dedicated API host or a trusted same-origin reverse proxy. Set `NODE_ENV=production`, `ALLOWED_ORIGINS=https://app.example.com` and `EXPO_PUBLIC_API_URL=https://api.example.com/api`. Forward Origin, cookies, Set-Cookie and WebSocket upgrades. Use matching localhost hostnames for development.

- Send credentials and `X-Xchango-Client: web` on browser API requests. Mutations also require a trusted Origin. Native HTTP clients continue to omit Origin and use bearer tokens.
- Login, signup, Google and refresh set two host-only HttpOnly session cookies with SameSite=Strict. Production adds Secure and cookie name prefixes. Access covers HTTP and Socket.IO at /, refresh is limited to /api/auth. POST empty JSON to /api/auth/refresh and /api/auth/logout.
- Tabs share an account. Local storage holds coordination flags only. Web Locks serialize rotations across supported tabs. Offline logout clears local UI and retries server logout on reconnect or the next app load. Until the server responds, cookies can remain in the browser.
- Use separate browser profiles to test two accounts. Refresh both tabs after changing builds. For browser verification run `node Server/tests/session-browser.cjs` from the repository root with the same prerequisites as chat-browser.cjs.

## Mobile App Integration

- Use `Authorization: Bearer <accessToken>` header for authenticated requests
- Store tokens securely (SecureStore/Keychain)
- For each native `POST /api/auth/refresh` operation, generate a fresh UUID v4 and save it in SecureStore with a fingerprint of the current refresh token before sending it as `X-Refresh-Request-Id`. Reuse that ID only for retries of this operation. Preserve the header on refresh and logout through the proxy and redact it from logs.
- If the response is lost, retry with the original credential and ID. For up to five minutes the server can return the same replacement refresh token while it is still active and the original token is unexpired. The client clears the pending request after saving the replacement. If logout happens first, send the pending ID with the original token so the server can revoke the replacement.
- Deploy the API before the mobile update. Older clients and browser cookies keep single-use rotation. The new mobile client needs the updated API for recovery. An expired recovery window or revoked session requires sign-in.
- From the repository root, run `node --test Server/tests/refresh-recovery.test.js` and `node Server/tests/native-session.cjs` with local MongoDB. For Android QA, use a disposable test API to drop a refresh before it reaches the handler, then separately drop its successful response after rotation. Verify chat reconnects and only one refresh session remains. Repeat the second drop while offline through retry, force-stop the app, restore connectivity and reopen within five minutes. Confirm session restoration and logout revocation.
- Connect to Socket.IO with `auth.token` and `extraHeaders: { "X-Xchango-Client": "native" }`. Preserve this header on proxy upgrades. Android can supply its own Origin. The native socket path requires a token and ignores cookies.
- Run `node Server/tests/native-session.cjs` from the repository root with both workspaces installed and local MongoDB running. This exercises the client with an in-memory SecureStore double and real HTTP and socket connections. Test secure storage and reconnect on Android and iOS devices before release.


