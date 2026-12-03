const mongoose = require("mongoose");
const { EXPENSE_CATEGORIES } = require("../utils/validation");

const ExpenseSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true,
  },
  title: {
    type: String,
    required: [true, "Expense title is required"],
    trim: true,
    maxlength: [100, "Expense title must be 100 characters or fewer"],
  },
  amount: {
    type: Number,
    required: [true, "Amount is required"],
    validate: {
      validator: (value) => Number.isFinite(value) && value > 0,
      message: "Amount must be a positive number greater than 0",
    },
  },
  category: {
    type: String,
    required: [true, "Category is required"],
    enum: {
      values: EXPENSE_CATEGORIES,
      message: `Category must be one of: ${EXPENSE_CATEGORIES.join(", ")}`,
    },
    default: "Other",
  },
  date: {
    type: Date,
    required: [true, "Date is required"],
    default: Date.now,
  },
  notes: {
    type: String,
    trim: true,
    maxlength: [500, "Notes must be 500 characters or fewer"],
  },
});

ExpenseSchema.index({ userId: 1, date: -1 });
ExpenseSchema.index({ userId: 1, category: 1, date: -1 });

module.exports = mongoose.model("Expense", ExpenseSchema);
