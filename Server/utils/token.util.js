const bcrypt = require("bcryptjs");

const SALT_ROUNDS = 10;

/**
 * Hash a refresh token before storing in the database.
 */
const hashToken = async (token) => {
  return bcrypt.hash(token, SALT_ROUNDS);
};

/**
 * Compare a plain refresh token against a hashed one.
 */
const compareToken = async (token, hashedToken) => {
  return bcrypt.compare(token, hashedToken);
};

module.exports = { hashToken, compareToken };
