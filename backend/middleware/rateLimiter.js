const rateLimit = require("express-rate-limit");

const createAuthLimiter = (overrides = {}) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      message: "Too many authentication attempts. Please try again later.",
    },
    ...overrides,
  });

const authLimiter = createAuthLimiter();

module.exports = {
  authLimiter,
  createAuthLimiter,
};
