<!-- codex:project-commands:start -->
# Project Command Memory

Xchango.app uses npm in separate Client (Expo React Native) and Server (Express, MongoDB, Socket.IO) workspaces. The GitNexus alias is `Xchango.app`. Keep Server/.env and Client/.env.local private.

- Start MongoDB, then run `npm start` in Server. Check `http://localhost:5000/health`.
- In Client, run `npm start` for the emulator or `npm run web` for web. For phones use `npm run start:device` on trusted Wi-Fi, adding `-- --host-ip <address>` when multiple adapters exist. For Android over USB, reverse ports 5000 and 8081 with adb and use `npm run start:device -- --usb`. See README.md for setup.
- From the repository root, run `npm --prefix Server test` for the client and server Node test suites. Run `node Server/tests/native-session.cjs` separately. Use Node 22 or later, dependencies installed in both workspaces and MongoDB on 127.0.0.1:27017.
- Run `npm --prefix Server run test:browser` for listing CRUD, exchange, chat recovery and notification regressions. Start Expo web at localhost:8081 with the default local API URL. Install Playwright Chromium and make @playwright/test available to Node (for example through NODE_PATH). The tests redirect the browser to temporary local APIs.
- Run `npm --prefix Server run test:android` with adb on PATH and ANDROID_SERIAL set to a dedicated, unlocked emulator (tested on API 34, English, 720×1520, 300 dpi, Expo Go SDK 54). Dismiss first-run prompts beforehand. The runner restarts Expo Go, starts Metro on 8083 and a disposable local API on 5016, then removes its port forwards and test database. Keep both ports free. The Android test creates a listing and sends the peer's offer via API, then checks form validation, editing, deletion, acceptance, history, socket recovery and reply in the app.
- With Expo web running on localhost:8081 and NODE_PATH pointing to the Playwright test installation, run `node Server/tests/session-browser.cjs`, `node Server/tests/chat-browser.cjs` and `node Server/tests/notifications-browser.cjs`.
- In Client, set EXPO_PUBLIC_API_URL to the intended HTTPS endpoint ending in /api before `npx expo export --platform all`. For connection changes, test login, live chat, reconnection and logout. Check GitNexus changes, `git diff --check` and `git status --short` before handoff.
<!-- codex:project-commands:end -->
