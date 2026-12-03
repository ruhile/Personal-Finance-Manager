const mongoose = require("mongoose");
const { EXPENSE_CATEGORIES } = require("../utils/validation");

const BudgetSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  category: {
    type: String,
    required: [true, "Category is required"],
    enum: {
      values: EXPENSE_CATEGORIES,
      message: `Category must be one of: ${EXPENSE_CATEGORIES.join(", ")}`,
    },
  },
  amount: {
    type: Number,
    required: [true, "Budget amount is required"],
    validate: {
      validator: (value) => Number.isFinite(value) && value > 0,
      message: "Budget amount must be a positive number greater than 0",
    },
  },
  month: {
    type: Number,
    required: [true, "Month is required"],
    validate: {
      validator: (value) => Number.isInteger(value) && value >= 1 && value <= 12,
      message: "Month must be an integer between 1 and 12",
    },
  },
  year: {
    type: Number,
    required: [true, "Year is required"],
    validate: {
      validator: (value) =>
        Number.isInteger(value) && value >= 2000 && value <= 2100,
      message: "Year must be an integer between 2000 and 2100",
    },
  },
});

BudgetSchema.index(
  { userId: 1, category: 1, month: 1, year: 1 },
  { unique: true }
);

module.exports = mongoose.model("Budget", BudgetSchema);
