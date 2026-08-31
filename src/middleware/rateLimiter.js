const rateLimit = require("express-rate-limit");

// Protects the underlying LinkedIn session from abuse as much as it protects this service —
// each request here is a live call against a real personal LinkedIn account.
const profileRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please slow down." },
});

module.exports = { profileRateLimiter };
