const mongoose = require("mongoose");
const Expense = require("../models/Expense");
const Income = require("../models/Income");
const Budget = require("../models/Budget");
const Savings = require("../models/Savings");

const SHORT_MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const roundCurrency = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const getUtcMonthBounds = (month, year) => {
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
  return { start, end };
};

const getLastSixUtcMonths = (referenceDate = new Date()) => {
  const refYear = referenceDate.getUTCFullYear();
  const refMonthIndex = referenceDate.getUTCMonth(); // 0..11
  const months = [];

  for (let offset = 5; offset >= 0; offset -= 1) {
    const start = new Date(Date.UTC(refYear, refMonthIndex - offset, 1, 0, 0, 0, 0));
    const year = start.getUTCFullYear();
    const month = start.getUTCMonth() + 1;
    const end = new Date(Date.UTC(year, month, 1, 0, 0, 0, 0));
    months.push({
      month,
      year,
      label: `${SHORT_MONTH_NAMES[month - 1]} ${year}`,
      start,
      end,
    });
  }

  return months;
};

const mergeBudgetsWithSpentMap = (budgetDocs, spentMap) => {
  if (!Array.isArray(budgetDocs) || budgetDocs.length === 0) {
    return [];
  }

  return budgetDocs.map((doc) => {
    const budget =
      doc && typeof doc.toObject === "function" ? doc.toObject() : { ...doc };
    const key = `${budget.year}-${budget.month}-${budget.category}`;
    const limit = roundCurrency(budget.amount);
    const spent = spentMap.get(key) || 0;
    const remaining = roundCurrency(limit - spent);
    const percentUsed = limit > 0 ? roundCurrency((spent / limit) * 100) : 0;

    return {
      ...budget,
      spent,
      remaining,
      percentUsed,
    };
  });
};

const attachBudgetSpending = async (userId, budgetDocs) => {
  if (!Array.isArray(budgetDocs) || budgetDocs.length === 0) {
    return [];
  }

  const plainBudgets = budgetDocs.map((doc) =>
    doc && typeof doc.toObject === "function" ? doc.toObject() : { ...doc }
  );

  // Deduplicate (month, year) pairs across the budgets being enriched
  const periodMap = new Map();
  for (const b of plainBudgets) {
    const key = `${b.year}-${b.month}`;
    if (!periodMap.has(key)) {
      const { start, end } = getUtcMonthBounds(b.month, b.year);
      periodMap.set(key, { date: { $gte: start, $lt: end } });
    }
  }

  const userObjectId =
    userId instanceof mongoose.Types.ObjectId
      ? userId
      : new mongoose.Types.ObjectId(userId);

  const aggregated = await Expense.aggregate([
    {
      $match: {
        userId: userObjectId,
        $or: Array.from(periodMap.values()),
      },
    },
    {
      $project: {
        amount: 1,
        category: {
          $cond: [
            {
              $or: [
                { $eq: ["$category", null] },
                { $eq: ["$category", ""] },
              ],
            },
            "Other",
            { $ifNull: ["$category", "Other"] },
          ],
        },
        month: { $month: { date: "$date", timezone: "UTC" } },
        year: { $year: { date: "$date", timezone: "UTC" } },
      },
    },
    {
      $group: {
        _id: {
          category: "$category",
          month: "$month",
          year: "$year",
        },
        spent: { $sum: "$amount" },
      },
    },
  ]);

  const spentMap = new Map();
  for (const row of aggregated) {
    const key = `${row._id.year}-${row._id.month}-${row._id.category}`;
    spentMap.set(key, roundCurrency(row.spent));
  }

  return mergeBudgetsWithSpentMap(plainBudgets, spentMap);
};

const enrichSavingsGoal = (goalDoc) => {
  const plain =
    goalDoc && typeof goalDoc.toObject === "function"
      ? goalDoc.toObject()
      : { ...goalDoc };

  const targetAmount = roundCurrency(plain.targetAmount || 0);
  const currentAmount = roundCurrency(plain.currentAmount || 0);
  const remainingAmount = roundCurrency(targetAmount - currentAmount);
  const progressPercent =
    targetAmount > 0 ? roundCurrency((currentAmount / targetAmount) * 100) : 0;

  return {
    ...plain,
    targetAmount,
    currentAmount,
    remainingAmount,
    progressPercent,
  };
};

const normalizeFieldOrOtherExpr = (fieldPath) => ({
  $cond: [
    {
      $or: [
        { $eq: [fieldPath, null] },
        { $eq: [fieldPath, ""] },
      ],
    },
    "Other",
    { $ifNull: [fieldPath, "Other"] },
  ],
});

const getFinancialSummary = async (userId, referenceDate = new Date()) => {
  const userObjectId =
    userId instanceof mongoose.Types.ObjectId
      ? userId
      : new mongoose.Types.ObjectId(userId);

  const sixMonths = getLastSixUtcMonths(referenceDate);
  const trendStart = sixMonths[0].start;
  const currentPeriod = sixMonths[sixMonths.length - 1];
  const trendEnd = currentPeriod.end;
  const currentMonthStart = currentPeriod.start;
  const currentMonthEnd = currentPeriod.end;

  const [incomeFacetRows, expenseFacetRows, budgetDocs, savingsDocs] =
    await Promise.all([
      Income.aggregate([
        { $match: { userId: userObjectId } },
        {
          $facet: {
            allTime: [{ $group: { _id: null, total: { $sum: "$amount" } } }],
            currentMonth: [
              { $match: { date: { $gte: currentMonthStart, $lt: currentMonthEnd } } },
              { $group: { _id: null, total: { $sum: "$amount" } } },
            ],
            monthlyTrend: [
              { $match: { date: { $gte: trendStart, $lt: trendEnd } } },
              {
                $group: {
                  _id: {
                    year: { $year: { date: "$date", timezone: "UTC" } },
                    month: { $month: { date: "$date", timezone: "UTC" } },
                  },
                  total: { $sum: "$amount" },
                },
              },
            ],
            recent: [
              { $sort: { date: -1, _id: -1 } },
              { $limit: 10 },
              {
                $project: {
                  _id: 1,
                  title: 1,
                  amount: 1,
                  date: 1,
                  source: normalizeFieldOrOtherExpr("$source"),
                },
              },
            ],
          },
        },
      ]),
      Expense.aggregate([
        { $match: { userId: userObjectId } },
        {
          $facet: {
            allTime: [{ $group: { _id: null, total: { $sum: "$amount" } } }],
            currentMonth: [
              { $match: { date: { $gte: currentMonthStart, $lt: currentMonthEnd } } },
              { $group: { _id: null, total: { $sum: "$amount" } } },
            ],
            monthlyTrend: [
              { $match: { date: { $gte: trendStart, $lt: trendEnd } } },
              {
                $group: {
                  _id: {
                    year: { $year: { date: "$date", timezone: "UTC" } },
                    month: { $month: { date: "$date", timezone: "UTC" } },
                  },
                  total: { $sum: "$amount" },
                },
              },
            ],
            categoryBreakdown: [
              { $match: { date: { $gte: currentMonthStart, $lt: currentMonthEnd } } },
              {
                $project: {
                  amount: 1,
                  category: normalizeFieldOrOtherExpr("$category"),
                },
              },
              {
                $group: {
                  _id: "$category",
                  total: { $sum: "$amount" },
                },
              },
              { $sort: { total: -1, _id: 1 } },
            ],
            recent: [
              { $sort: { date: -1, _id: -1 } },
              { $limit: 10 },
              {
                $project: {
                  _id: 1,
                  title: 1,
                  amount: 1,
                  date: 1,
                  category: normalizeFieldOrOtherExpr("$category"),
                },
              },
            ],
          },
        },
      ]),
      Budget.find({
        userId: userObjectId,
        month: currentPeriod.month,
        year: currentPeriod.year,
      }).sort({ category: 1 }),
      Savings.find({ userId: userObjectId }).sort({ createdAt: -1, _id: -1 }),
    ]);

  const incomeFacet = incomeFacetRows[0] || {};
  const expenseFacet = expenseFacetRows[0] || {};

  const totalIncome = roundCurrency(
    (incomeFacet.allTime && incomeFacet.allTime[0] && incomeFacet.allTime[0].total) || 0
  );
  const totalExpenses = roundCurrency(
    (expenseFacet.allTime && expenseFacet.allTime[0] && expenseFacet.allTime[0].total) || 0
  );
  const currentBalance = roundCurrency(totalIncome - totalExpenses);

  const monthlyIncome = roundCurrency(
    (incomeFacet.currentMonth &&
      incomeFacet.currentMonth[0] &&
      incomeFacet.currentMonth[0].total) ||
      0
  );
  const monthlyExpenses = roundCurrency(
    (expenseFacet.currentMonth &&
      expenseFacet.currentMonth[0] &&
      expenseFacet.currentMonth[0].total) ||
      0
  );
  const monthlySavings = roundCurrency(monthlyIncome - monthlyExpenses);

  const incomeTrendMap = new Map();
  for (const row of incomeFacet.monthlyTrend || []) {
    incomeTrendMap.set(
      `${row._id.year}-${row._id.month}`,
      roundCurrency(row.total)
    );
  }

  const expenseTrendMap = new Map();
  for (const row of expenseFacet.monthlyTrend || []) {
    expenseTrendMap.set(
      `${row._id.year}-${row._id.month}`,
      roundCurrency(row.total)
    );
  }

  const monthlyTrends = sixMonths.map((period) => {
    const key = `${period.year}-${period.month}`;
    return {
      month: period.month,
      year: period.year,
      label: period.label,
      income: incomeTrendMap.get(key) || 0,
      expenses: expenseTrendMap.get(key) || 0,
    };
  });

  const currentMonthSpentMap = new Map();
  const categoryBreakdown = (expenseFacet.categoryBreakdown || []).map((row) => {
    const total = roundCurrency(row.total);
    currentMonthSpentMap.set(
      `${currentPeriod.year}-${currentPeriod.month}-${row._id}`,
      total
    );
    const percentage =
      monthlyExpenses > 0 ? roundCurrency((total / monthlyExpenses) * 100) : 0;
    return {
      category: row._id,
      total,
      percentage,
    };
  });

  const recentTransactions = [
    ...(incomeFacet.recent || []).map((item) => ({
      _id: item._id,
      type: "income",
      title: item.title,
      amount: roundCurrency(item.amount),
      date: item.date,
      categoryOrSource: item.source || "Other",
    })),
    ...(expenseFacet.recent || []).map((item) => ({
      _id: item._id,
      type: "expense",
      title: item.title,
      amount: roundCurrency(item.amount),
      date: item.date,
      categoryOrSource: item.category || "Other",
    })),
  ]
    .sort((a, b) => {
      const dateDiff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (dateDiff !== 0) return dateDiff;
      const idCmp = String(b._id).localeCompare(String(a._id));
      if (idCmp !== 0) return idCmp;
      return a.type.localeCompare(b.type);
    })
    .slice(0, 10);

  const budgets = mergeBudgetsWithSpentMap(budgetDocs, currentMonthSpentMap);
  const savingsGoals = savingsDocs.map(enrichSavingsGoal);

  return {
    overview: {
      totalIncome,
      totalExpenses,
      currentBalance,
      monthlyIncome,
      monthlyExpenses,
      monthlySavings,
      month: currentPeriod.month,
      year: currentPeriod.year,
    },
    monthlyTrends,
    categoryBreakdown,
    recentTransactions,
    budgets,
    savingsGoals,
  };
};

module.exports = {
  roundCurrency,
  getUtcMonthBounds,
  getLastSixUtcMonths,
  attachBudgetSpending,
  enrichSavingsGoal,
  getFinancialSummary,
};
