const test = require("node:test");
const assert = require("node:assert/strict");
const mongoose = require("mongoose");

const Expense = require("../models/Expense");
const Income = require("../models/Income");
const Budget = require("../models/Budget");
const Savings = require("../models/Savings");
const {
  EXPENSE_CATEGORIES,
  INCOME_SOURCES,
  validateTitle,
  validateExpenseTitle,
  validatePositiveAmount,
  validateNonNegativeAmount,
  validateExpenseCategory,
  validateIncomeSource,
  validateDate,
  validateNotes,
  validateMonth,
  validateYear,
} = require("../utils/validation");

const sampleUserId = () => new mongoose.Types.ObjectId();

test("Expense schema validates required fields and defaults legacy category to Other", async () => {
  const doc = new Expense({
    userId: sampleUserId(),
    title: "Dinner",
    amount: 450,
  });
  await doc.validate();
  assert.equal(doc.category, "Other");
  assert.ok(doc.date instanceof Date);

  const validCategorized = new Expense({
    userId: sampleUserId(),
    title: "Metro pass",
    amount: 1200,
    category: "Transportation",
    date: new Date("2026-02-28T23:59:59.000Z"),
    notes: "Monthly pass",
  });
  await validCategorized.validate();

  const invalidCategory = new Expense({
    userId: sampleUserId(),
    title: "Coffee",
    amount: 100,
    category: "InvalidCat",
  });
  await assert.rejects(() => invalidCategory.validate(), /Category must be one of/);

  const nonPositiveAmount = new Expense({
    userId: sampleUserId(),
    title: "Coffee",
    amount: 0,
    category: "Food",
  });
  await assert.rejects(() => nonPositiveAmount.validate(), /positive number/);
});

test("Income schema validates required fields, optional source default, and positive amount", async () => {
  const defaultIncome = new Income({
    userId: sampleUserId(),
    title: "Bonus",
    amount: 5000,
  });
  await defaultIncome.validate();
  assert.equal(defaultIncome.source, "Other");
  assert.ok(defaultIncome.date instanceof Date);

  const salary = new Income({
    userId: sampleUserId(),
    title: "March Salary",
    amount: 55000,
    source: "Salary",
    notes: "Net payout",
  });
  await salary.validate();

  const invalidSource = new Income({
    userId: sampleUserId(),
    title: "Gift",
    amount: 500,
    source: "Lottery",
  });
  await assert.rejects(() => invalidSource.validate(), /Source must be one of/);

  const negativeAmount = new Income({
    userId: sampleUserId(),
    title: "Salary",
    amount: -100,
  });
  await assert.rejects(() => negativeAmount.validate(), /positive number/);
});

test("Budget schema validates category, month/year bounds, positive limit, and unique compound index", async () => {
  const validBudget = new Budget({
    userId: sampleUserId(),
    category: "Food",
    amount: 8000,
    month: 3,
    year: 2026,
  });
  await validBudget.validate();

  const invalidMonth = new Budget({
    userId: sampleUserId(),
    category: "Food",
    amount: 8000,
    month: 13,
    year: 2026,
  });
  await assert.rejects(() => invalidMonth.validate(), /Month must be an integer/);

  const nonIntMonth = new Budget({
    userId: sampleUserId(),
    category: "Food",
    amount: 8000,
    month: 3.5,
    year: 2026,
  });
  await assert.rejects(() => nonIntMonth.validate(), /Month must be an integer/);

  const zeroBudget = new Budget({
    userId: sampleUserId(),
    category: "Bills",
    amount: 0,
    month: 1,
    year: 2026,
  });
  await assert.rejects(() => zeroBudget.validate(), /positive number/);

  const indexes = Budget.schema.indexes();
  const hasUniqueCompound = indexes.some(
    ([fields, options]) =>
      fields.userId === 1 &&
      fields.category === 1 &&
      fields.month === 1 &&
      fields.year === 1 &&
      options &&
      options.unique === true
  );
  assert.equal(hasUniqueCompound, true);
});

test("Savings schema allows currentAmount >= 0 and enforces targetAmount > 0", async () => {
  const goal = new Savings({
    userId: sampleUserId(),
    title: "Emergency Fund",
    targetAmount: 100000,
  });
  await goal.validate();
  assert.equal(goal.currentAmount, 0);
  assert.ok(goal.createdAt instanceof Date);

  const negativeCurrent = new Savings({
    userId: sampleUserId(),
    title: "Emergency Fund",
    targetAmount: 100000,
    currentAmount: -1,
  });
  await assert.rejects(() => negativeCurrent.validate(), /greater than or equal to 0/);

  const zeroTarget = new Savings({
    userId: sampleUserId(),
    title: "Emergency Fund",
    targetAmount: 0,
    currentAmount: 100,
  });
  await assert.rejects(() => zeroTarget.validate(), /positive number/);
});

test("Stage 2 validation helpers handle categories, sources, amounts, dates, notes, and period bounds", () => {
  assert.equal(EXPENSE_CATEGORIES.includes("Food"), true);
  assert.equal(EXPENSE_CATEGORIES.includes("Other"), true);
  assert.equal(INCOME_SOURCES.includes("Salary"), true);
  assert.equal(INCOME_SOURCES.includes("Other"), true);

  assert.equal(validateTitle("  Groceries ", "Income title").value, "Groceries");
  assert.equal(validateExpenseTitle("").valid, false);
  assert.equal(validatePositiveAmount("250.5").value, 250.5);
  assert.equal(validatePositiveAmount(0).valid, false);
  assert.equal(validateNonNegativeAmount(0).value, 0);
  assert.equal(validateNonNegativeAmount(-0.01).valid, false);

  assert.equal(validateExpenseCategory("Bills").value, "Bills");
  assert.equal(validateExpenseCategory("", { required: true }).valid, false);
  assert.equal(validateExpenseCategory("", { required: false }).value, "Other");
  assert.equal(validateExpenseCategory("Crypto").valid, false);

  assert.equal(validateIncomeSource().value, "Other");
  assert.equal(validateIncomeSource("Freelancing").value, "Freelancing");
  assert.equal(validateIncomeSource("Unknown").valid, false);

  const monthEnd = validateDate("2026-01-31T23:59:59.999Z");
  assert.equal(monthEnd.valid, true);
  assert.equal(monthEnd.value.toISOString(), "2026-01-31T23:59:59.999Z");
  assert.equal(validateDate("not-a-date").valid, false);
  assert.equal(validateDate(undefined, { required: true }).valid, false);
  assert.equal(validateDate(undefined, { required: false }).valid, true);

  assert.equal(validateNotes("  utility bill  ").value, "utility bill");
  assert.equal(validateNotes("a".repeat(501)).valid, false);
  assert.equal(validateNotes(123).valid, false);

  assert.equal(validateMonth("12").value, 12);
  assert.equal(validateMonth(0).valid, false);
  assert.equal(validateYear("2026").value, 2026);
  assert.equal(validateYear(1999).valid, false);
});
