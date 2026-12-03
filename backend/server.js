require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const helmet = require("helmet");

const { validateEnv, getAllowedOrigins } = require("./config/env");
const expenseRoutes = require("./routes/expense");
const incomeRoutes = require("./routes/income");
const budgetRoutes = require("./routes/budgets");
const savingsRoutes = require("./routes/savings");
const summaryRoutes = require("./routes/summary");
const authRoutes = require("./routes/auth");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

const createApp = ({
  allowedOrigins = getAllowedOrigins(),
  authRouter = authRoutes,
  summaryRouter = summaryRoutes,
} = {}) => {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        const err = new Error("Not allowed by CORS");
        err.statusCode = 403;
        return callback(err);
      },
    })
  );

  app.use(express.json({ limit: "100kb" }));

  app.use("/api/expenses", expenseRoutes);
  app.use("/api/income", incomeRoutes);
  app.use("/api/budgets", budgetRoutes);
  app.use("/api/savings", savingsRoutes);
  app.use("/api/summary", summaryRouter);
  app.use("/api/auth", authRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};

const startServer = async () => {
  let config;
  try {
    config = validateEnv();
  } catch (err) {
    console.error(`❌ Startup configuration error: ${err.message}`);
    process.exit(1);
    return null;
  }

  try {
    await mongoose.connect(config.mongoUri);
    console.log("✅ MongoDB Connected");
  } catch (err) {
    console.error("❌ MongoDB Connection Error:", err);
    process.exit(1);
    return null;
  }

  const app = createApp({ allowedOrigins: config.allowedOrigins });
  return app.listen(config.port, () =>
    console.log(`🚀 Server running on port ${config.port}`)
  );
};

if (require.main === module) {
  startServer();
}

module.exports = {
  createApp,
  startServer,
};
