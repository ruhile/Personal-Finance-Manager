const express = require("express");
const mongoose = require("mongoose");
const Savings = require("../models/Savings");
const authMiddleware = require("../middleware/auth");
const {
  validateTitle,
  validatePositiveAmount,
  validateNonNegativeAmount,
  validateDate,
  validateNotes,
} = require("../utils/validation");
const { enrichSavingsGoal } = require("../utils/financeCalculations");

const router = express.Router();

// Protect all savings goal routes
router.use(authMiddleware);

// 📌 Get all savings goals for the authenticated user
router.get("/", async (req, res, next) => {
  try {
    const goals = await Savings.find({ userId: req.userId }).sort({
      createdAt: -1,
      _id: -1,
    });
    res.json(goals.map(enrichSavingsGoal));
  } catch (error) {
    console.error("Error fetching savings goals:", error);
    return next(error);
  }
});

// 📌 Create a savings goal for the authenticated user
router.post("/", async (req, res, next) => {
  try {
    const titleCheck = validateTitle(req.body.title, "Savings goal title");
    if (!titleCheck.valid) {
      return res.status(400).json({ message: titleCheck.message });
    }

    const targetCheck = validatePositiveAmount(
      req.body.targetAmount,
      "Target amount"
    );
    if (!targetCheck.valid) {
      return res.status(400).json({ message: targetCheck.message });
    }

    let currentAmount = 0;
    if (
      req.body.currentAmount !== undefined &&
      req.body.currentAmount !== null &&
      req.body.currentAmount !== ""
    ) {
      const currentCheck = validateNonNegativeAmount(
        req.body.currentAmount,
        "Current amount"
      );
      if (!currentCheck.valid) {
        return res.status(400).json({ message: currentCheck.message });
      }
      currentAmount = currentCheck.value;
    }

    const targetDateCheck = validateDate(req.body.targetDate, {
      required: false,
      fieldName: "Target date",
    });
    if (!targetDateCheck.valid) {
      return res.status(400).json({ message: targetDateCheck.message });
    }

    const notesCheck = validateNotes(req.body.notes);
    if (!notesCheck.valid) {
      return res.status(400).json({ message: notesCheck.message });
    }

    const payload = {
      userId: req.userId,
      title: titleCheck.value,
      targetAmount: targetCheck.value,
      currentAmount,
    };
    if (targetDateCheck.value !== undefined) {
      payload.targetDate = targetDateCheck.value;
    }
    if (notesCheck.value !== undefined) {
      payload.notes = notesCheck.value;
    }

    const newGoal = new Savings(payload);
    await newGoal.save();

    res.status(201).json(enrichSavingsGoal(newGoal));
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Error creating savings goal:", error);
    return next(error);
  }
});

// 📌 Update a savings goal owned by the authenticated user
router.put("/:id", async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Savings goal not found" });
    }

    const { title, targetAmount, currentAmount, targetDate, notes } = req.body;
    const updateFields = {};
    const unsetFields = {};

    if (title !== undefined) {
      const titleCheck = validateTitle(title, "Savings goal title");
      if (!titleCheck.valid) {
        return res.status(400).json({ message: titleCheck.message });
      }
      updateFields.title = titleCheck.value;
    }

    if (targetAmount !== undefined) {
      const targetCheck = validatePositiveAmount(
        targetAmount,
        "Target amount"
      );
      if (!targetCheck.valid) {
        return res.status(400).json({ message: targetCheck.message });
      }
      updateFields.targetAmount = targetCheck.value;
    }

    if (currentAmount !== undefined) {
      const currentCheck = validateNonNegativeAmount(
        currentAmount,
        "Current amount"
      );
      if (!currentCheck.valid) {
        return res.status(400).json({ message: currentCheck.message });
      }
      updateFields.currentAmount = currentCheck.value;
    }

    if (targetDate !== undefined) {
      if (targetDate === null || targetDate === "") {
        unsetFields.targetDate = 1;
      } else {
        const targetDateCheck = validateDate(targetDate, {
          required: true,
          fieldName: "Target date",
        });
        if (!targetDateCheck.valid) {
          return res.status(400).json({ message: targetDateCheck.message });
        }
        updateFields.targetDate = targetDateCheck.value;
      }
    }

    if (notes !== undefined) {
      const notesCheck = validateNotes(notes);
      if (!notesCheck.valid) {
        return res.status(400).json({ message: notesCheck.message });
      }
      updateFields.notes = notesCheck.value === undefined ? "" : notesCheck.value;
    }

    if (
      Object.keys(updateFields).length === 0 &&
      Object.keys(unsetFields).length === 0
    ) {
      return res
        .status(400)
        .json({ message: "Provide at least one field to update" });
    }

    const updateQuery = {};
    if (Object.keys(updateFields).length > 0) {
      updateQuery.$set = updateFields;
    }
    if (Object.keys(unsetFields).length > 0) {
      updateQuery.$unset = unsetFields;
    }

    const updatedGoal = await Savings.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      updateQuery,
      { new: true, runValidators: true }
    );
    if (!updatedGoal) {
      return res.status(404).json({ message: "Savings goal not found" });
    }
    res.json(enrichSavingsGoal(updatedGoal));
  } catch (error) {
    if (error.name === "ValidationError") {
      return res.status(400).json({ message: error.message });
    }
    console.error("Error updating savings goal:", error);
    return next(error);
  }
});

// 📌 Delete a savings goal owned by the authenticated user
router.delete("/:id", async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Savings goal not found" });
    }

    const deletedGoal = await Savings.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });
    if (!deletedGoal) {
      return res.status(404).json({ message: "Savings goal not found" });
    }
    res.json({ message: "Savings goal deleted successfully" });
  } catch (error) {
    console.error("Error deleting savings goal:", error);
    return next(error);
  }
});

module.exports = router;
