const express = require("express");
const mongoose = require("mongoose");
const Budget = require("../models/Budget");
const authMiddleware = require("../middleware/auth");
const {
  validateExpenseCategory,
  validatePositiveAmount,
  validateMonth,
  validateYear,
} = require("../utils/validation");
const { attachBudgetSpending } = require("../utils/financeCalculations");

const router = express.Router();

const DUPLICATE_BUDGET_MESSAGE =
  "A budget already exists for this category, month, and year";

// Protect all budget routes
router.use(authMiddleware);

// 📌 Get budgets for the authenticated user (optionally filtered by month and year)
router.get("/", async (req, res, next) => {
  try {
    const query = { userId: req.userId };

    if (req.query.month !== undefined && req.query.month !== "") {
      const monthCheck = validateMonth(req.query.month);
      if (!monthCheck.valid) {
        return res.status(400).json({ message: monthCheck.message });
      }
      query.month = monthCheck.value;
    }

    if (req.query.year !== undefined && req.query.year !== "") {
      const yearCheck = validateYear(req.query.year);
      if (!yearCheck.valid) {
        return res.status(400).json({ message: yearCheck.message });
      }
      query.year = yearCheck.value;
    }

    const budgets = await Budget.find(query).sort({
      year: -1,
      month: -1,
      category: 1,
    });
    const enriched = await attachBudgetSpending(req.userId, budgets);
    res.json(enriched);
  } catch (error) {
    console.error("Error fetching budgets:", error);
    return next(error);
  }
});

// 📌 Create a monthly category budget for the authenticated user
router.post("/", async (req, res, next) => {
  try {
    const categoryCheck = validateExpenseCategory(req.body.category, {
      required: true,
    });
    if (!categoryCheck.valid) {
      return res.status(400).json({ message: categoryCheck.message });
    }

    const amountCheck = validatePositiveAmount(
      req.body.amount,
      "Budget amount"
    );
    if (!amountCheck.valid) {
      return res.status(400).json({ message: amountCheck.message });
    }

    const monthCheck = validateMonth(req.body.month);
    if (!monthCheck.valid) {
      return res.status(400).json({ message: monthCheck.message });
    }

    const yearCheck = validateYear(req.body.year);
    if (!yearCheck.valid) {
      return res.status(400).json({ message: yearCheck.message });
    }

    const existing = await Budget.findOne({
      userId: req.userId,
      category: categoryCheck.value,
      month: monthCheck.value,
      year: yearCheck.value,
    });
    if (existing) {
      return res.status(409).json({ message: DUPLICATE_BUDGET_MESSAGE });
    }

    const newBudget = new Budget({
      userId: req.userId,
      category: categoryCheck.value,
      amount: amountCheck.value,
      month: monthCheck.value,
      year: yearCheck.value,
    });
    await newBudget.save();

    const [enriched] = await attachBudgetSpending(req.userId, [newBudget]);
    res.status(201).json(enriched);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: DUPLICATE_BUDGET_MESSAGE });
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Error creating budget:", error);
    return next(error);
  }
});

// 📌 Update a budget owned by the authenticated user
router.put("/:id", async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Budget not found" });
    }

    const existingBudget = await Budget.findOne({
      _id: req.params.id,
      userId: req.userId,
    });
    if (!existingBudget) {
      return res.status(404).json({ message: "Budget not found" });
    }

    const { category, amount, month, year } = req.body;
    const updateFields = {};

    if (category !== undefined) {
      const categoryCheck = validateExpenseCategory(category, {
        required: true,
      });
      if (!categoryCheck.valid) {
        return res.status(400).json({ message: categoryCheck.message });
      }
      updateFields.category = categoryCheck.value;
    }

    if (amount !== undefined) {
      const amountCheck = validatePositiveAmount(amount, "Budget amount");
      if (!amountCheck.valid) {
        return res.status(400).json({ message: amountCheck.message });
      }
      updateFields.amount = amountCheck.value;
    }

    if (month !== undefined) {
      const monthCheck = validateMonth(month);
      if (!monthCheck.valid) {
        return res.status(400).json({ message: monthCheck.message });
      }
      updateFields.month = monthCheck.value;
    }

    if (year !== undefined) {
      const yearCheck = validateYear(year);
      if (!yearCheck.valid) {
        return res.status(400).json({ message: yearCheck.message });
      }
      updateFields.year = yearCheck.value;
    }

    if (Object.keys(updateFields).length === 0) {
      return res
        .status(400)
        .json({ message: "Provide at least one field to update" });
    }

    const targetCategory = updateFields.category ?? existingBudget.category;
    const targetMonth = updateFields.month ?? existingBudget.month;
    const targetYear = updateFields.year ?? existingBudget.year;

    const duplicate = await Budget.findOne({
      _id: { $ne: req.params.id },
      userId: req.userId,
      category: targetCategory,
      month: targetMonth,
      year: targetYear,
    });
    if (duplicate) {
      return res.status(409).json({ message: DUPLICATE_BUDGET_MESSAGE });
    }

    const updatedBudget = await Budget.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      updateFields,
      { new: true, runValidators: true }
    );
    if (!updatedBudget) {
      return res.status(404).json({ message: "Budget not found" });
    }

    const [enriched] = await attachBudgetSpending(req.userId, [updatedBudget]);
    res.json(enriched);
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: DUPLICATE_BUDGET_MESSAGE });
    }
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Error updating budget:", error);
    return next(error);
  }
});

// 📌 Delete a budget owned by the authenticated user
router.delete("/:id", async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Budget not found" });
    }

    const deletedBudget = await Budget.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });
    if (!deletedBudget) {
      return res.status(404).json({ message: "Budget not found" });
    }
    res.json({ message: "Budget deleted successfully" });
  } catch (error) {
    console.error("Error deleting budget:", error);
    return next(error);
  }
});

module.exports = router;
