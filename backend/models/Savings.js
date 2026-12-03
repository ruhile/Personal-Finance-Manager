const mongoose = require("mongoose");

const SavingsSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true,
  },
  title: {
    type: String,
    required: [true, "Savings goal title is required"],
    trim: true,
    maxlength: [100, "Savings goal title must be 100 characters or fewer"],
  },
  targetAmount: {
    type: Number,
    required: [true, "Target amount is required"],
    validate: {
      validator: (value) => Number.isFinite(value) && value > 0,
      message: "Target amount must be a positive number greater than 0",
    },
  },
  currentAmount: {
    type: Number,
    required: [true, "Current amount is required"],
    default: 0,
    validate: {
      validator: (value) => Number.isFinite(value) && value >= 0,
      message: "Current amount must be a number greater than or equal to 0",
    },
  },
  targetDate: {
    type: Date,
  },
  notes: {
    type: String,
    trim: true,
    maxlength: [500, "Notes must be 500 characters or fewer"],
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

SavingsSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("Savings", SavingsSchema);
