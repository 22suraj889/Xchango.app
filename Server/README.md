# Xchango Backend API

Complete backend for Xchango mobile application - an item-exchange platform.

## 🚀 Features

- **Authentication**: Email/password signup with OTP verification, Google OAuth, JWT with refresh token rotation
- **Items**: CRUD operations with geo-location queries and pagination
- **Exchanges**: Request, accept, delete exchanges with automatic chat creation
- **Chats**: Real-time messaging with WebSocket (Socket.IO)
- **Notifications**: Push notifications for exchange events and messages
- **User Profiles**: Profile management with secure updates

## 📁 Project Structure

```
src/
├── app.js                 # Express app configuration
├── server.js              # Server entry point with Socket.IO
├── routes.js              # Main routes configuration
├── config/                # Configuration files
│   ├── db.js             # MongoDB connection
│   ├── jwt.js            # JWT utilities
│   ├── google.js         # Google OAuth verification
│   └── env.js            # Environment variables
├── modules/              # Feature modules
│   ├── auth/            # Authentication
│   ├── users/           # User management
│   ├── items/           # Items CRUD
│   ├── exchanges/       # Exchange logic
│   ├── chats/           # Chat & WebSocket
│   ├── notifications/   # Notifications
│   └── help/            # Help & About
├── middlewares/          # Express middlewares
│   ├── auth.middleware.js
│   ├── error.middleware.js
│   └── rateLimit.middleware.js
└── utils/               # Utility functions
    ├── otp.util.js
    ├── token.util.js
    └── geo.util.js
```

## 🛠️ Setup

### Prerequisites

- Node.js (v16 or higher)
- MongoDB (local or cloud instance)
- Google OAuth Client ID (for Google authentication)

### Installation

1. Install dependencies:
```bash
npm install
```

2. Create `.env` file in the `Server` directory:
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://localhost:27017/xchango
JWT_ACCESS_SECRET=your-secret-key
JWT_REFRESH_SECRET=your-refresh-secret-key
GOOGLE_CLIENT_ID=your-google-client-id
```

3. Start the server:
```bash
npm run dev    # Development with nodemon
# or
npm start      # Production
```

## 📡 API Endpoints

### Authentication
- `POST /api/auth/signup` - Register new user (requires OTP)
- `POST /api/auth/login` - Login with email/password
- `POST /api/auth/google` - Authenticate with Google
- `POST /api/auth/refresh` - Refresh access token
- `POST /api/auth/logout` - Logout and invalidate token
- `POST /api/auth/send-phone-otp` and `POST /api/auth/verify-phone-otp` - Verify a mobile number
- `POST /api/auth/send-email-otp` and `POST /api/auth/verify-email-otp` - Verify an email address

### Users
- `GET /api/users/me` - Get current user profile
- `PUT /api/users/update-username` - Update username
- `PUT /api/users/update-email` - Update email (requires OTP)
- `POST /api/users/send-email-update-otp` - Send OTP for email update

### Items
- `GET /api/items` - Get items (with pagination & distance filter)
- `GET /api/items/:id` - Get item by ID
- `POST /api/items` - Create new item (authenticated)
- `PUT /api/items/:id` - Update item (authenticated)
- `DELETE /api/items/:id` - Delete item (authenticated)

### Exchanges
- `POST /api/exchanges/request` - Create exchange request
- `POST /api/exchanges/accept` - Accept exchange request
- `POST /api/exchanges/delete` - Delete exchange request
- `GET /api/exchanges/active` - Get active exchanges
- `GET /api/exchanges/history` - Get exchange history (last week)

### Chats
- `GET /api/chats` - Get user's chats
- `GET /api/chats/:chatId/messages` - Get chat messages
- `POST /api/chats/:chatId/messages` - Send message
- `PUT /api/chats/:chatId/seen` - Mark messages as seen
- `GET /api/chats/unread-count` - Get unread message count

### Notifications
- `GET /api/notifications` - Get notifications
- `GET /api/notifications/unread-count` - Get unread count
- `PUT /api/notifications/:id/read` - Mark as read
- `PUT /api/notifications/read-all` - Mark all as read
- `DELETE /api/notifications/:id` - Delete notification

### Help
- `GET /api/help` - Get help information
- `GET /api/help/about` - Get about information

## 🔐 Authentication

The API uses JWT tokens for authentication:

1. **Access Token**: Short-lived (15 minutes), sent in a web cookie or native `Authorization: Bearer <token>` header
2. **Refresh Token**: Long-lived (30 days), used to get new access tokens
3. **Refresh Token Rotation**: Each refresh invalidates the previous token for security

### Website

Follow [browser session setup](SETUP.md#browser-sessions) for cookie, origin and request requirements.

### Mobile App Integration

- Store tokens securely (e.g., SecureStore on React Native, Keychain on iOS)
- Send access token in `Authorization` header for protected routes
- Use refresh token endpoint when access token expires
- No cookies or localStorage assumptions

## 🌐 WebSocket (Socket.IO)

Real-time chat is available via WebSocket:

Web connects with credentials and an access cookie. Native clients pass the token explicitly.
```javascript
socket = io(serverUrl, {
  extraHeaders: { "X-Xchango-Client": "native" },
  auth: { token: accessToken }
});
```

**Events**:
- `join-chat` - Join a chat room
- `send-message` - Send a message
- `typing` - User is typing
- `stop-typing` - User stopped typing
- `new-message` - Receive new message (server event)

## 📍 Geo-Location Queries

Items support location-based queries:

- Use `lat`, `lng`, and `maxDistance` (in km) query parameters
- Example: `GET /api/items?lat=40.7128&lng=-74.0060&maxDistance=10`

## 🔔 Notifications

Notifications are automatically created for:
- New exchange requests
- Exchange accepted
- New messages

## 🧪 Testing

Development uses terminal codes. See [production OTP delivery](SETUP.md#production-otp-delivery) for Resend email, MSG91 SMS, and isolated signup tests.

## 📝 Notes

- All timestamps are in UTC
- Exchange requests expire after 1 week
- Items are marked as PENDING when exchange is requested
- Chat is automatically created when exchange is accepted
- Refresh tokens are hashed before storing in database

## 🚨 Error Handling

All errors follow a consistent format:
```json
{
  "success": false,
  "error": "Error message"
}
```

## 📄 License

ISC


