const getRequiredEnv = (name) => {
  const value = process.env[name];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
};

const getAllowedOrigins = () => {
  const raw = process.env.CLIENT_ORIGIN;
  const configured =
    typeof raw === "string" && raw.trim()
      ? raw
          .split(",")
          .map((origin) => origin.trim().replace(/\/+$/, ""))
          .filter(Boolean)
      : [];

  if (process.env.NODE_ENV !== "production") {
    if (!configured.includes("http://localhost:3000")) {
      configured.push("http://localhost:3000");
    }
  }

  return configured;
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

  const allowedOrigins = getAllowedOrigins();
  if (process.env.NODE_ENV === "production" && allowedOrigins.length === 0) {
    console.warn(
      "⚠️ CLIENT_ORIGIN is not configured in production; browser cross-origin requests will be rejected by CORS."
    );
  }

  return {
    mongoUri: process.env.MONGO_URI.trim(),
    jwtSecret: process.env.JWT_SECRET.trim(),
    port: process.env.PORT || 5000,
    allowedOrigins,
  };
};

const getJwtSecret = () => getRequiredEnv("JWT_SECRET");

module.exports = {
  validateEnv,
  getJwtSecret,
  getAllowedOrigins,
};
