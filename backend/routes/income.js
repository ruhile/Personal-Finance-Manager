const express = require("express");
const mongoose = require("mongoose");
const Income = require("../models/Income");
const authMiddleware = require("../middleware/auth");
const {
  validateTitle,
  validatePositiveAmount,
  validateIncomeSource,
  validateDate,
  validateNotes,
} = require("../utils/validation");
const { buildDateRangeFilter } = require("../utils/queryFilters");

const router = express.Router();

// Protect all income routes
router.use(authMiddleware);

const normalizeIncomeDoc = (income) => {
  const plain =
    income && typeof income.toObject === "function"
      ? income.toObject()
      : { ...income };
  if (!plain.source) {
    plain.source = "Other";
  }
  return plain;
};

// 📌 Get all income records for the authenticated user (newest-first, with optional filters)
router.get("/", async (req, res, next) => {
  try {
    const query = { userId: req.userId };

    if (
      req.query.source !== undefined &&
      req.query.source !== "" &&
      req.query.source !== "All"
    ) {
      const sourceCheck = validateIncomeSource(req.query.source, {
        required: true,
      });
      if (!sourceCheck.valid) {
        return res.status(400).json({ message: sourceCheck.message });
      }
      query.source = sourceCheck.value;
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

    const records = await Income.find(query).sort({ date: -1, _id: -1 });
    res.json(records.map(normalizeIncomeDoc));
  } catch (error) {
    console.error("Error fetching income:", error);
    return next(error);
  }
});

// 📌 Add an income record for the authenticated user
router.post("/", async (req, res, next) => {
  try {
    const titleCheck = validateTitle(req.body.title, "Income title");
    if (!titleCheck.valid) {
      return res.status(400).json({ message: titleCheck.message });
    }

    const amountCheck = validatePositiveAmount(req.body.amount);
    if (!amountCheck.valid) {
      return res.status(400).json({ message: amountCheck.message });
    }

    const sourceCheck = validateIncomeSource(req.body.source, {
      required: false,
    });
    if (!sourceCheck.valid) {
      return res.status(400).json({ message: sourceCheck.message });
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

    const incomePayload = {
      userId: req.userId,
      title: titleCheck.value,
      amount: amountCheck.value,
      source: sourceCheck.value,
    };
    if (dateCheck.value !== undefined) {
      incomePayload.date = dateCheck.value;
    }
    if (notesCheck.value !== undefined) {
      incomePayload.notes = notesCheck.value;
    }

    const newIncome = new Income(incomePayload);
    await newIncome.save();

    res.status(201).json(normalizeIncomeDoc(newIncome));
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Error adding income:", error);
    return next(error);
  }
});

// 📌 Update an income record owned by the authenticated user
router.put("/:id", async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Income record not found" });
    }

    const { title, amount, source, date, notes } = req.body;
    const updateFields = {};

    if (title !== undefined) {
      const titleCheck = validateTitle(title, "Income title");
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

    if (source !== undefined) {
      const sourceCheck = validateIncomeSource(source, { required: true });
      if (!sourceCheck.valid) {
        return res.status(400).json({ message: sourceCheck.message });
      }
      updateFields.source = sourceCheck.value;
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

    const updatedIncome = await Income.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      updateFields,
      { new: true, runValidators: true }
    );
    if (!updatedIncome) {
      return res.status(404).json({ message: "Income record not found" });
    }
    res.json(normalizeIncomeDoc(updatedIncome));
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Error updating income:", error);
    return next(error);
  }
});

// 📌 Delete an income record owned by the authenticated user
router.delete("/:id", async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Income record not found" });
    }

    const deletedIncome = await Income.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });
    if (!deletedIncome) {
      return res.status(404).json({ message: "Income record not found" });
    }
    res.json({ message: "Income record deleted successfully" });
  } catch (error) {
    console.error("Error deleting income:", error);
    return next(error);
  }
});

module.exports = router;
