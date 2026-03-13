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
   JWT_ACCESS_SECRET=your-super-secret-access-token-key
   JWT_REFRESH_SECRET=your-super-secret-refresh-token-key
   GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
   ```

3. **Start MongoDB**
   
   Make sure MongoDB is running on your system or use a cloud instance (MongoDB Atlas).

4. **Run the Server**
   ```bash
   npm run dev    # Development mode with auto-reload
   # or
   npm start      # Production mode
   ```

## Important Notes

- **Old Files**: The old `index.js` and `routes/userRoutes.js` are from the previous structure. The new backend is in the `src/` directory.
- **Entry Point**: The new entry point is `src/server.js` (configured in `package.json`).
- **OTP Service**: Currently mocked. Replace `src/utils/otp.util.js` with actual SMS service (Twilio, AWS SNS, etc.) for production.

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


