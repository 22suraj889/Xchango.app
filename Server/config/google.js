const { OAuth2Client } = require("google-auth-library");
const { GOOGLE_CLIENT_ID } = require("./env");

const client = new OAuth2Client(GOOGLE_CLIENT_ID);

/**
 * Verify a Google ID token sent from the mobile app.
 * Returns { googleId, email, name, picture } or throws.
 */
const verifyGoogleToken = async (idToken) => {
  const ticket = await client.verifyIdToken({
    idToken,
    audience: GOOGLE_CLIENT_ID,
  });

  const payload = ticket.getPayload();

  return {
    googleId: payload.sub,
    email: payload.email,
    name: payload.name || payload.email.split("@")[0],
    picture: payload.picture || "",
  };
};

module.exports = { verifyGoogleToken };
