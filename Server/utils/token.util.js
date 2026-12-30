const { createHash } = require("node:crypto");

// Refresh tokens are high-entropy signed values. Digest every byte so that
// two JWTs sharing the same header and initial claims remain distinct.
const hashToken = (token) => createHash("sha256").update(token).digest("hex");

module.exports = { hashToken };
