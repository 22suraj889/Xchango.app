const { OAuth2Client } = require("google-auth-library");
const { GOOGLE_CLIENT_ID } = require("./env");

const client = new OAuth2Client(GOOGLE_CLIENT_ID);

/**
 * Verify a Google ID token sent from the mobile app.
 * Returns { googleId, email, name, picture } or throws.
 */
const verifyGoogleToken = async (idToken) => {
  if (!GOOGLE_CLIENT_ID?.trim()) throw new Error("Google sign-in unavailable.");
  const ticket = await client.verifyIdToken({
    idToken,
    audience: GOOGLE_CLIENT_ID,
  });

  const payload = ticket.getPayload();

  if (typeof payload?.sub !== "string" || !payload.sub.trim() ||
      payload.email_verified !== true || typeof payload.email !== "string" || !payload.email.trim() ||
      payload.aud !== GOOGLE_CLIENT_ID) {
    throw new Error("Invalid Google identity.");
  }

  return {
    googleId: payload.sub,
    email: payload.email.trim().toLowerCase(),
    name: typeof payload.name === "string" && payload.name.trim() ? payload.name : "member",
    picture: payload.picture || "",
  };
};

module.exports = { verifyGoogleToken };
