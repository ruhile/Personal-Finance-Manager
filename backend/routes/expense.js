const express = require("express");
const mongoose = require("mongoose");
const Expense = require("../models/Expense");
const authMiddleware = require("../middleware/auth");
const {
  validateExpenseTitle,
  validatePositiveAmount,
  validateExpenseCategory,
  validateDate,
  validateNotes,
} = require("../utils/validation");
const { buildDateRangeFilter } = require("../utils/queryFilters");

const router = express.Router();

// Protect all expense routes
router.use(authMiddleware);

const normalizeExpenseDoc = (expense) => {
  const plain =
    expense && typeof expense.toObject === "function"
      ? expense.toObject()
      : { ...expense };
  if (!plain.category) {
    plain.category = "Other";
  }
  return plain;
};

// 📌 Get all expenses for the authenticated user (newest-first, with optional filters)
router.get("/", async (req, res, next) => {
  try {
    const query = { userId: req.userId };

    if (
      req.query.category !== undefined &&
      req.query.category !== "" &&
      req.query.category !== "All"
    ) {
      const categoryCheck = validateExpenseCategory(req.query.category, {
        required: true,
      });
      if (!categoryCheck.valid) {
        return res.status(400).json({ message: categoryCheck.message });
      }
      if (categoryCheck.value === "Other") {
        query.$or = [
          { category: "Other" },
          { category: { $exists: false } },
          { category: null },
          { category: "" },
        ];
      } else {
        query.category = categoryCheck.value;
      }
    }

    const dateRange = buildDateRangeFilter(
      req.query.startDate,
      req.query.endDate
    );
    if (!dateRange.valid) {
      return res.status(400).json({ message: dateRange.message });
    }
    if (dateRange.filter) {
      query.date = dateRange.filter;
    }

    const expenses = await Expense.find(query).sort({ date: -1, _id: -1 });
    res.json(expenses.map(normalizeExpenseDoc));
  } catch (error) {
    console.error("Error fetching expenses:", error);
    return next(error);
  }
});

// 📌 Add an expense for the authenticated user
router.post("/", async (req, res, next) => {
  try {
    const titleCheck = validateExpenseTitle(req.body.title);
    if (!titleCheck.valid) {
      return res.status(400).json({ message: titleCheck.message });
    }

    const amountCheck = validatePositiveAmount(req.body.amount);
    if (!amountCheck.valid) {
      return res.status(400).json({ message: amountCheck.message });
    }

    const categoryCheck = validateExpenseCategory(req.body.category, {
      required: false,
    });
    if (!categoryCheck.valid) {
      return res.status(400).json({ message: categoryCheck.message });
    }

    const dateCheck = validateDate(req.body.date, {
      required: false,
      fieldName: "Date",
    });
    if (!dateCheck.valid) {
      return res.status(400).json({ message: dateCheck.message });
    }

    const notesCheck = validateNotes(req.body.notes);
    if (!notesCheck.valid) {
      return res.status(400).json({ message: notesCheck.message });
    }

    const expensePayload = {
      userId: req.userId,
      title: titleCheck.value,
      amount: amountCheck.value,
      category: categoryCheck.value,
    };
    if (dateCheck.value !== undefined) {
      expensePayload.date = dateCheck.value;
    }
    if (notesCheck.value !== undefined) {
      expensePayload.notes = notesCheck.value;
    }

    const newExpense = new Expense(expensePayload);
    await newExpense.save();

    res.status(201).json(normalizeExpenseDoc(newExpense));
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Error adding expense:", error);
    return next(error);
  }
});

// 📌 Update an expense owned by the authenticated user
router.put("/:id", async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Expense not found" });
    }

    const { title, amount, category, date, notes } = req.body;
    const updateFields = {};

    if (title !== undefined) {
      const titleCheck = validateExpenseTitle(title);
      if (!titleCheck.valid) {
        return res.status(400).json({ message: titleCheck.message });
      }
      updateFields.title = titleCheck.value;
    }

    if (amount !== undefined) {
      const amountCheck = validatePositiveAmount(amount);
      if (!amountCheck.valid) {
        return res.status(400).json({ message: amountCheck.message });
      }
      updateFields.amount = amountCheck.value;
    }

    if (category !== undefined) {
      const categoryCheck = validateExpenseCategory(category, {
        required: true,
      });
      if (!categoryCheck.valid) {
        return res.status(400).json({ message: categoryCheck.message });
      }
      updateFields.category = categoryCheck.value;
    }

    if (date !== undefined) {
      const dateCheck = validateDate(date, {
        required: true,
        fieldName: "Date",
      });
      if (!dateCheck.valid) {
        return res.status(400).json({ message: dateCheck.message });
      }
      updateFields.date = dateCheck.value;
    }

    if (notes !== undefined) {
      const notesCheck = validateNotes(notes);
      if (!notesCheck.valid) {
        return res.status(400).json({ message: notesCheck.message });
      }
      updateFields.notes = notesCheck.value === undefined ? "" : notesCheck.value;
    }

    if (Object.keys(updateFields).length === 0) {
      return res
        .status(400)
        .json({ message: "Provide at least one field to update" });
    }

    const updatedExpense = await Expense.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      updateFields,
      { new: true, runValidators: true }
    );
    if (!updatedExpense) {
      return res.status(404).json({ message: "Expense not found" });
    }
    res.json(normalizeExpenseDoc(updatedExpense));
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Error updating expense:", error);
    return next(error);
  }
});

// 📌 Delete an expense owned by the authenticated user
router.delete("/:id", async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Expense not found" });
    }

    const deletedExpense = await Expense.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });
    if (!deletedExpense) {
      return res.status(404).json({ message: "Expense not found" });
    }
    res.json({ message: "Expense deleted successfully" });
  } catch (error) {
    console.error("Error deleting expense:", error);
    return next(error);
  }
});

module.exports = router;
