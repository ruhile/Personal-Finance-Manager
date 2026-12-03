const mongoose = require("mongoose");
const { INCOME_SOURCES } = require("../utils/validation");

const IncomeSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true,
  },
  title: {
    type: String,
    required: [true, "Income title is required"],
    trim: true,
    maxlength: [100, "Income title must be 100 characters or fewer"],
  },
  amount: {
    type: Number,
    required: [true, "Amount is required"],
    validate: {
      validator: (value) => Number.isFinite(value) && value > 0,
      message: "Amount must be a positive number greater than 0",
    },
  },
  source: {
    type: String,
    enum: {
      values: INCOME_SOURCES,
      message: `Source must be one of: ${INCOME_SOURCES.join(", ")}`,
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

IncomeSchema.index({ userId: 1, date: -1 });

module.exports = mongoose.model("Income", IncomeSchema);
