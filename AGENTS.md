<!-- codex:project-commands:start -->
# Project Command Memory

Xchango.app uses npm in separate Client (Expo React Native) and Server (Express, MongoDB, Socket.IO) workspaces. The GitNexus alias is `Xchango.app`. Keep Server/.env and Client/.env.local private.

- Start MongoDB, then run `npm start` in Server. Check `http://localhost:5000/health`.
- In Client, run `npm start` for the emulator or `npm run web` for web. For phones use `npm run start:device` on trusted Wi-Fi, adding `-- --host-ip <address>` when multiple adapters exist. For Android over USB, reverse ports 5000 and 8081 with adb and use `npm run start:device -- --usb`. See README.md for setup.
- From the repository root, run `node --test Client/tests/*.test.cjs`, `node --test Server/test/*.test.js Server/tests/*.test.js` and `node Server/tests/native-session.cjs`. Use a local test MongoDB. Check package scripts before assuming a lint or test command exists.
- With Expo web running on localhost:8081 and NODE_PATH pointing to the Playwright test installation, run `node Server/tests/session-browser.cjs`, `node Server/tests/chat-browser.cjs` and `node Server/tests/notifications-browser.cjs`.
- In Client, set EXPO_PUBLIC_API_URL to the intended HTTPS endpoint ending in /api before `npx expo export --platform all`. For connection changes, test login, live chat, reconnection and logout. Check GitNexus changes, `git diff --check` and `git status --short` before handoff.
<!-- codex:project-commands:end -->
