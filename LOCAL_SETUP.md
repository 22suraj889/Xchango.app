# Run Xchango locally

Use the private development ZIP shared by your teammate. It contains the configuration for the API and Expo app. Your local MongoDB starts with its own data. The ZIP contains no user accounts or listings.

## 1. Get the project

Install Git, Node.js 22 or later with npm, and MongoDB Community Server. Start MongoDB on `127.0.0.1:27017`. On Windows, open **Services** and start **MongoDB** if it was installed as a service.

For Android, also install Android Studio, start a virtual device in Device Manager, and install Expo Go compatible with **SDK 54** on the emulator. You can run the web version without Android Studio.

While [PR #2](https://github.com/22suraj889/Xchango.app/pull/2) is open, clone its branch from a terminal with access to the repository.

```sh
git clone --branch abhijeet/xchango-dev https://github.com/22suraj889/Xchango.app.git
cd Xchango.app
node --version
npm --version
```

If you already have a checkout, save your work first, then run `git fetch origin`, `git switch abhijeet/xchango-dev` and `git pull --ff-only`. After the PR merges, use the updated `main` branch.

## 2. Place the two private files

Extract the ZIP outside the repository. Copy each file into the matching folder. On macOS, press **Command + Shift + .** in Finder to show hidden files. If you already have local settings, back them up privately before replacing anything.

| File in the ZIP | Destination from the project root | Purpose |
| --- | --- | --- |
| `Server/.env` | `Server/.env` | Local database, signing keys, Google and address lookup |
| `Client/.env.local` | `Client/.env.local` | Public Google client ID and automatic API selection |

Keep the filenames exactly as shown, without a `.txt` extension. Leave `EXPO_PUBLIC_API_URL` blank for web and the Android emulator. The app selects the host automatically for API calls and chat.

```sh
git check-ignore Client/.env.local Server/.env
```

Both paths should print. Keep the ZIP and real values private. Never put server secrets in the app or commit them. The [client example](Client/.env.example) and [server example](Server/.env.example) document the settings. You can skip copying those examples when using the ZIP.

## 3. Install dependencies once

From the project root, run both commands. Repeat after a lockfile changes.

```sh
npm --prefix Server ci
npm --prefix Client ci
```

## 4. Start the API and app

Open two terminals at the project root. Keep both running.

**Terminal 1 — API**

```sh
cd Server
npm start
```

Wait for MongoDB to connect. Open [the health check](http://localhost:5000/health) in a browser. It should return HTTP 200 before you start the app.

**Terminal 2 — Android emulator**

```sh
cd Client
npm start
```

Press **a** in the Expo terminal once the emulator is running. Android reaches the computer at `http://10.0.2.2:5000/api`.

**Web option** — Run these commands in terminal 2 instead, then open [localhost:8081](http://localhost:8081).

```sh
cd Client
npm run web
```

**Physical phone option** — Connect both devices to the same trusted Wi-Fi. In `Client`, run `npm run start:device` and scan the QR code in a compatible Expo Go. If the wrong adapter is selected, run `npm run start:device -- --host-ip 192.168.1.20` with your computer's actual LAN address. Check `http://192.168.1.20:5000/health` from the phone using that same address.

## 5. Check the first signup

1. Choose **Sign Up** and use test details. The first account must be created locally even if you have an account on another machine.
2. Request the email and phone codes. Read the latest six-digit code for each step in **terminal 1**. Development mode sends no real email or SMS.
3. Enter an address that the geocoding service can resolve. This step needs internet access even with a local database.
4. Finish signup, log out and sign back in. Create a listing and refresh to confirm it persists.

Stop each terminal with **Ctrl+C**. On subsequent runs, start MongoDB and repeat step 4. Restart the affected process after editing an env file.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| API cannot connect to MongoDB | Confirm the database service is running on port 27017. Installing Compass alone does not start a database. |
| Expo offers another port | Free port 8081 and restart Expo. The supplied browser origins allow port 8081. |
| App cannot reach the API | Check the health URL first. Remove any stale API override and restart from `Client` with `npm start -- --clear`. On a phone, check LAN access to ports 5000 and 8081. |
| Signup reports an invalid address | Try a complete address. Confirm both geocoding settings in `Server/.env` with the teammate who supplied the ZIP. |
| No OTP appears | Check the API terminal and confirm the server loaded `Server/.env` in development mode. See [server setup](Server/SETUP.md) for live delivery requirements. |
