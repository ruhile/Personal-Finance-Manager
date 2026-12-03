const getRequiredEnv = (name) => {
  const value = process.env[name];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
};

const validateEnv = () => {
  const requiredVars = ["MONGO_URI", "JWT_SECRET"];
  const missing = requiredVars.filter((name) => {
    const value = process.env[name];
    return typeof value !== "string" || !value.trim();
  });

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}`
    );
  }

  return {
    mongoUri: process.env.MONGO_URI.trim(),
    jwtSecret: process.env.JWT_SECRET.trim(),
    port: process.env.PORT || 5000,
    allowedOrigins: getAllowedOrigins(),
  };
};

const getJwtSecret = () => getRequiredEnv("JWT_SECRET");

const getAllowedOrigins = () => {
  const raw = process.env.CLIENT_ORIGIN;
  if (typeof raw !== "string" || !raw.trim()) {
    return [];
  }
  return raw
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
};

module.exports = {
  validateEnv,
  getJwtSecret,
  getAllowedOrigins,
};
