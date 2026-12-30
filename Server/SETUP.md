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
- Development OTPs appear only in the local server terminal. Outside development, OTP signup and verification return 503 until real delivery is integrated. Keep development servers private.
- Existing sessions need a fresh login. Web sessions are scoped to the tab and accessible to scripts on that origin. Native clients use SecureStore. Logout revokes the selected refresh token when online. Already issued access tokens remain valid until expiry.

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
2. Configure OTP service for production (Twilio/AWS SNS)
3. Set up MongoDB indexes (some are auto-created, but verify)
4. Configure CORS for your mobile app domain in production
5. Set strong JWT secrets in production

## Mobile App Integration

- Use `Authorization: Bearer <accessToken>` header for authenticated requests
- Store tokens securely (SecureStore/Keychain)
- Implement token refresh logic using `/api/auth/refresh`
- Connect to WebSocket for real-time chat: `socket.io` with auth token


