const express = require("express");
const authMiddleware = require("../middleware/auth");
const { getFinancialSummary } = require("../utils/financeCalculations");

const createSummaryRouter = ({ getNow = () => new Date() } = {}) => {
  const router = express.Router();

  router.use(authMiddleware);

  // 📌 Get user-specific financial summary
  router.get("/", async (req, res, next) => {
    try {
      const summary = await getFinancialSummary(req.userId, getNow());
      res.json(summary);
    } catch (error) {
      console.error("Error generating financial summary:", error);
      return next(error);
    }
  });

  return router;
};

const router = createSummaryRouter();
router.createSummaryRouter = createSummaryRouter;

module.exports = router;
