// Keep provider, parser and database details out of responses and logs.
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  const reject = (status, error) => res.status(status).json({ success: false, error });
  if (err.code === 11000) return reject(409, "Record already exists.");
  if (err.name === "JsonWebTokenError") return reject(401, "Invalid token.");
  if (err.status === 413) return reject(413, "Request too large.");
  if (err.name === "ValidationError" || err.name === "CastError" ||
      (err.status >= 400 && err.status < 500)) return reject(400, "Invalid request.");
  console.error("Unexpected server error.");
  return reject(500, "Internal server error.");
};

module.exports = errorHandler;
