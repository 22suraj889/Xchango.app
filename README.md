# Xchango

Xchango is a cross-platform exchange app for listing unused items and connecting with people who want them. It uses an Expo/React Native client and an Express/MongoDB backend with real-time chat over Socket.IO.

## Features

- User signup and login with phone/email OTP or Google authentication
- Secure access and refresh tokens
- Profile management and location-based setup
- Create, browse, edit, and remove item listings
- Request, accept, and track item exchanges
- Real-time one-to-one chat with typing indicators
- Notifications and unread-message counts
- Android, iOS, and web support through Expo

## Tech Stack

### Client

- React Native 0.81
- Expo 54
- React Navigation
- Axios
- Socket.IO Client
- Expo Secure Store, Location, and Image Picker

### Server

- Node.js
- Express 5
- MongoDB and Mongoose
- Socket.IO
- JWT authentication
- Google Auth Library
- bcryptjs

## Project Structure

```text
Xchango/
├── Client/                  # Expo React Native application
│   ├── src/
│   │   ├── api/             # Axios API client
│   │   ├── context/         # Authentication context
│   │   ├── navigation/      # Stack and drawer navigation
│   │   ├── screens/         # App screens
│   │   └── utils/           # Storage and platform helpers
│   └── package.json
├── Server/                  # Express/MongoDB API
│   ├── config/              # Environment, database, JWT, and Google config
│   ├── middlewares/         # Authentication and request middleware
│   ├── modules/             # Auth, users, items, exchanges, chats, and notifications
│   ├── utils/               # OTP, geo, and token helpers
│   ├── app.js
│   └── server.js
└── README.md
```

## Prerequisites

- Node.js 22 or newer (required by the client build tools, tested on Node.js 24)
- npm
- MongoDB running locally or a MongoDB Atlas connection string
- Expo Go or an Android/iOS emulator for mobile testing

## Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/22suraj889/Xchango.app.git
cd Xchango.app
```

### 2. Configure the backend

Create `Server/.env`:

```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/xchango
JWT_ACCESS_SECRET=replace-with-a-long-random-access-secret
JWT_REFRESH_SECRET=replace-with-a-long-random-refresh-secret
JWT_VERIFICATION_SECRET=replace-with-a-long-random-verification-secret
GOOGLE_CLIENT_ID=your-google-oauth-client-id

# Optional geocoding integration
DISTANCE_MATRIX_GEOCODING_API_KEY=
DISTANCE_MATRIX_GEOCODING_URL=
```

Start MongoDB locally, or replace `MONGODB_URI` with a MongoDB Atlas URI.

For Google sign-in, set `EXPO_PUBLIC_GOOGLE_CLIENT_ID` in `Client/.env.local` to the same public Web client ID as `GOOGLE_CLIENT_ID` on the server. See [Google sign-in setup](Server/SETUP.md#google-sign-in) for the local origin and tests.

### 3. Install and start the backend

```bash
cd Server
npm install
npm start
```

The API will be available at `http://localhost:5000/api`, and the health check at `http://localhost:5000/health`.

> In development, use the six-digit codes printed in the server terminal. No messages are sent. Production signup requires [Resend and MSG91 configuration](Server/SETUP.md#production-otp-delivery).

### 4. Install and start the client

Open a second terminal:

```bash
cd Client
npm ci
npm start
```

Use the committed lockfile to keep the Expo SDK 54 dependencies aligned. After an SDK upgrade, review the npm overrides in `Client/package.json` and rerun `npm audit`, `npx expo install --check` and `npx expo export --platform all`.

Choose Android, iOS, or web from the Expo menu. You can also run a platform directly:

```bash
npm run android
npm run ios
npm run web
```

## Device API Configuration

Start the API in `Server` with `npm start`. Run the commands below in `Client` with any previous Expo process stopped. The device launcher sets the API address for that Expo session only, overriding `EXPO_PUBLIC_API_URL` without editing your environment files. Socket.IO uses the same host and port without the final `/api`.

### Phone on trusted Wi-Fi

Connect the computer and phone to the same trusted network. Use test accounts only because local development uses HTTP. Run `npm run start:device` and scan the Expo QR code. If multiple adapters are listed, choose the computer's Wi-Fi IPv4 address. For example, if it is 192.168.1.20, run

```bash
npm run start:device -- --host-ip 192.168.1.20
```

Open `http://192.168.1.20:5000/health` on the phone using your actual address. If unreachable, check the network for client isolation or use USB on Android. Keep firewall protection enabled. For a different API port, append `--api-port 5014` and use the same port in the health check.

### Android over USB

Connect one authorized Android device with USB debugging enabled. With Expo Go installed and Android platform tools on your PATH, run

```bash
adb reverse tcp:8081 tcp:8081
adb reverse tcp:5000 tcp:5000
npm run start:device -- --usb
```

Open `exp://127.0.0.1:8081` in Expo Go. Repeat the reverse commands after reconnecting the cable. If you changed the API port, replace both occurrences of 5000 with that port and pass it to the launcher. Remove the mappings when finished with `adb reverse --remove tcp:5000` and `adb reverse --remove tcp:8081`.

### Verify and switch back

Sign in with a test account, open a chat and exchange messages with a second account. Reconnect and confirm any missed messages arrive once. Sign out before switching servers. Restart Expo normally with `npm start` for the Android emulator (`http://10.0.2.2:5000/api`) or `npm run web` for the browser (`http://localhost:5000/api`).

For a hosted backend or a release build, set `EXPO_PUBLIC_API_URL` to the full HTTPS endpoint, such as `https://api.example.com/api`, before starting Expo normally or building. This value is public. Keep secrets out of it. The API host must also route `/socket.io/` and support WebSocket upgrades.

## API Overview

| Area | Base path | Authentication |
| --- | --- | --- |
| Authentication | `/api/auth` | Public for auth endpoints |
| Users | `/api/users` | Protected |
| Items | `/api/items` | Public reads; protected writes |
| Exchanges | `/api/exchanges` | Protected |
| Chats | `/api/chats` | Protected |
| Notifications | `/api/notifications` | Protected |
| Help | `/api/help` | Public |

Browser requests use [HttpOnly session cookies](Server/SETUP.md#browser-sessions). Native HTTP requests use:

```http
Authorization: Bearer <access-token>
```

Native Socket.IO connections require the access token:

```javascript
{
  extraHeaders: { "X-Xchango-Client": "native" },
  auth: {
    token: accessToken
  }
}
```

## Development Notes

- Web tabs share session cookies. Native clients store tokens in Expo SecureStore.
- The backend expires OTP codes after five minutes.
- `npm start` runs the backend with Nodemon; stop and restart it after environment or server changes.
- Keep JWT secrets and OAuth credentials private and out of source control.
- Set ALLOWED_ORIGINS to the exact HTTPS web origins allowed in production.

## Contributing

1. Create a branch from `main`.
2. Make focused changes with clear commit messages.
3. Test both the Expo client and Express API.
4. Open a pull request describing the change and test coverage.

## License

License terms have not yet been specified for this repository.
