const test = require("node:test");
const assert = require("node:assert/strict");
const { PassThrough } = require("node:stream");
const http = require("node:http");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const { createApp } = require("../server");
const { createSummaryRouter } = require("../routes/summary");
const Expense = require("../models/Expense");
const Income = require("../models/Income");
const Budget = require("../models/Budget");
const Savings = require("../models/Savings");

const invokeApp = (app, { method = "GET", url = "/", headers = {} } = {}) =>
  new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = "127.0.0.1";

    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = { ...headers };
    req.ip = "127.0.0.1";
    req.push(null);

    const resHeaders = {};
    const chunks = [];
    const res = new PassThrough();
    res.statusCode = 200;
    res.locals = {};
    res.setHeader = (name, value) => {
      resHeaders[name.toLowerCase()] = value;
    };
    res.getHeader = (name) => resHeaders[name.toLowerCase()];
    res.getHeaders = () => ({ ...resHeaders });
    res.removeHeader = (name) => {
      delete resHeaders[name.toLowerCase()];
    };
    res.hasHeader = (name) => name.toLowerCase() in resHeaders;
    res.writeHead = (statusCode, hdrs) => {
      res.statusCode = statusCode;
      if (hdrs) {
        for (const [k, v] of Object.entries(hdrs)) {
          res.setHeader(k, v);
        }
      }
      return res;
    };
    res.write = (chunk) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return true;
    };
    res.end = (chunk) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const text = Buffer.concat(chunks).toString("utf8");
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      resolve({ status: res.statusCode, headers: resHeaders, text, body: json });
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
    });
  });

const matchesQuery = (doc, query) => {
  for (const [key, cond] of Object.entries(query)) {
    if (key === "userId" || key === "_id") {
      if (!doc[key] || doc[key].toString() !== cond.toString()) return false;
      continue;
    }
    if (key === "date" && cond && typeof cond === "object") {
      const t = new Date(doc.date).getTime();
      if (cond.$gte && t < new Date(cond.$gte).getTime()) return false;
      if (cond.$lt && t >= new Date(cond.$lt).getTime()) return false;
      if (cond.$lte && t > new Date(cond.$lte).getTime()) return false;
      continue;
    }
    if (doc[key] !== cond) return false;
  }
  return true;
};

const runFacetPipeline = (docs, pipeline, labelField) => {
  const topMatch = pipeline.find((s) => s.$match).$match;
  const userDocs = docs.filter((d) => matchesQuery(d, topMatch));
  const facet = pipeline.find((s) => s.$facet).$facet;

  const filterFacetDocs = (stages) => {
    const matchStage = stages.find((s) => s.$match);
    return matchStage
      ? userDocs.filter((d) => matchesQuery(d, matchStage.$match))
      : userDocs;
  };

  const allTimeDocs = filterFacetDocs(facet.allTime);
  const allTimeTotal = allTimeDocs.reduce((s, d) => s + Number(d.amount), 0);

  const curDocs = filterFacetDocs(facet.currentMonth);
  const curTotal = curDocs.reduce((s, d) => s + Number(d.amount), 0);

  const trendDocs = filterFacetDocs(facet.monthlyTrend);
  const trendMap = new Map();
  for (const d of trendDocs) {
    const dt = new Date(d.date);
    const year = dt.getUTCFullYear();
    const month = dt.getUTCMonth() + 1;
    const key = `${year}-${month}`;
    if (!trendMap.has(key)) {
      trendMap.set(key, { _id: { year, month }, total: 0 });
    }
    trendMap.get(key).total += Number(d.amount);
  }

  const recentDocs = [...userDocs]
    .sort((a, b) => {
      const diff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (diff !== 0) return diff;
      return String(b._id).localeCompare(String(a._id));
    })
    .slice(0, 10)
    .map((d) => ({
      _id: d._id,
      title: d.title,
      amount: d.amount,
      date: d.date,
      [labelField]: d[labelField] ? d[labelField] : "Other",
    }));

  const out = {
    allTime: allTimeDocs.length > 0 ? [{ _id: null, total: allTimeTotal }] : [],
    currentMonth: curDocs.length > 0 ? [{ _id: null, total: curTotal }] : [],
    monthlyTrend: Array.from(trendMap.values()),
    recent: recentDocs,
  };

  if (facet.categoryBreakdown) {
    const catDocs = filterFacetDocs(facet.categoryBreakdown);
    const catMap = new Map();
    for (const d of catDocs) {
      const cat = d.category ? d.category : "Other";
      catMap.set(cat, (catMap.get(cat) || 0) + Number(d.amount));
    }
    out.categoryBreakdown = Array.from(catMap.entries())
      .map(([_id, total]) => ({ _id, total }))
      .sort((a, b) => b.total - a.total || a._id.localeCompare(b._id));
  }

  return [out];
};

const setupSummaryStubs = () => {
  const incomeStore = [];
  const expenseStore = [];
  const budgetStore = [];
  const savingsStore = [];

  const orig = {
    iAgg: Income.aggregate,
    eAgg: Expense.aggregate,
    bFind: Budget.find,
    sFind: Savings.find,
  };

  Income.aggregate = async (pipeline) =>
    runFacetPipeline(incomeStore, pipeline, "source");
  Expense.aggregate = async (pipeline) =>
    runFacetPipeline(expenseStore, pipeline, "category");
  Budget.find = (query) => ({
    sort: async () =>
      budgetStore
        .filter((d) => matchesQuery(d, query))
        .sort((a, b) => a.category.localeCompare(b.category)),
  });
  Savings.find = (query) => ({
    sort: async () =>
      savingsStore
        .filter((d) => matchesQuery(d, query))
        .sort(
          (a, b) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        ),
  });

  return {
    incomeStore,
    expenseStore,
    budgetStore,
    savingsStore,
    restore() {
      Income.aggregate = orig.iAgg;
      Expense.aggregate = orig.eAgg;
      Budget.find = orig.bFind;
      Savings.find = orig.sFind;
    },
  };
};

test("Stage 5: GET /api/summary handles unauthenticated, zero-activity, and independent savings goals", async () => {
  const prevJwt = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "stage5-test-secret";
  const stores = setupSummaryStubs();

  try {
    const summaryRouter = createSummaryRouter({
      getNow: () => new Date("2026-02-15T12:00:00.000Z"),
    });
    const app = createApp({
      allowedOrigins: ["http://localhost:3000"],
      summaryRouter,
    });

    const unauth = await invokeApp(app, { method: "GET", url: "/api/summary" });
    assert.equal(unauth.status, 401);

    const userA = new mongoose.Types.ObjectId();
    const tokenA = jwt.sign({ id: userA.toString() }, process.env.JWT_SECRET);

    // Add a savings goal only (must NOT affect income, expenses, balance, or monthly savings)
    stores.savingsStore.push({
      _id: new mongoose.Types.ObjectId(),
      userId: userA,
      title: "House Deposit",
      targetAmount: 500000,
      currentAmount: 100000,
      createdAt: new Date("2026-02-01T00:00:00.000Z"),
    });

    const res = await invokeApp(app, {
      method: "GET",
      url: "/api/summary",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.overview, {
      totalIncome: 0,
      totalExpenses: 0,
      currentBalance: 0,
      monthlyIncome: 0,
      monthlyExpenses: 0,
      monthlySavings: 0,
      month: 2,
      year: 2026,
    });
    assert.equal(res.body.monthlyTrends.length, 6);
    assert.deepEqual(
      res.body.monthlyTrends.map((m) => m.label),
      ["Sep 2025", "Oct 2025", "Nov 2025", "Dec 2025", "Jan 2026", "Feb 2026"]
    );
    assert.equal(
      res.body.monthlyTrends.every((m) => m.income === 0 && m.expenses === 0),
      true
    );
    assert.deepEqual(res.body.categoryBreakdown, []);
    assert.deepEqual(res.body.recentTransactions, []);
    assert.deepEqual(res.body.budgets, []);
    assert.equal(res.body.savingsGoals.length, 1);
    assert.equal(res.body.savingsGoals[0].remainingAmount, 400000);
    assert.equal(res.body.savingsGoals[0].progressPercent, 20);
  } finally {
    stores.restore();
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
  }
});

test("Stage 5: GET /api/summary computes totals, 6-month year rollover, category breakdown, recent top-10, budgets, and isolation", async () => {
  const prevJwt = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "stage5-test-secret";
  const stores = setupSummaryStubs();

  try {
    const summaryRouter = createSummaryRouter({
      getNow: () => new Date("2026-02-20T10:00:00.000Z"),
    });
    const app = createApp({
      allowedOrigins: ["http://localhost:3000"],
      summaryRouter,
    });

    const userA = new mongoose.Types.ObjectId();
    const userB = new mongoose.Types.ObjectId();
    const tokenA = jwt.sign({ id: userA.toString() }, process.env.JWT_SECRET);

    // Older income outside 6-month window (counts in all-time totalIncome/currentBalance only)
    stores.incomeStore.push({
      _id: new mongoose.Types.ObjectId(),
      userId: userA,
      title: "Old Bonus",
      amount: 10000,
      source: "Salary",
      date: new Date("2025-07-15T10:00:00.000Z"),
    });

    // Income inside 6-month rollover window (Sep 2025, Jan 2026, Feb 2026)
    stores.incomeStore.push(
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        title: "Sep Freelance",
        amount: 20000,
        source: "Freelancing",
        date: new Date("2025-09-10T10:00:00.000Z"),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        title: "Jan End Salary",
        amount: 40000,
        source: "Salary",
        date: new Date("2026-01-31T23:59:59.999Z"),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        title: "Feb Start Salary",
        amount: 50000,
        source: "Salary",
        date: new Date("2026-02-01T00:00:00.000Z"),
      }
    );

    // Expenses: older + Nov 2025 + Jan 2026 + 8 Feb 2026 items (making >10 combined tx) including legacy no-category
    stores.expenseStore.push(
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        title: "Old Laptop",
        amount: 5000,
        category: "Shopping",
        date: new Date("2025-06-01T00:00:00.000Z"),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        title: "Nov Flight",
        amount: 6000,
        category: "Transportation",
        date: new Date("2025-11-20T00:00:00.000Z"),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        title: "Jan Rent",
        amount: 12000,
        category: "Housing",
        date: new Date("2026-01-31T23:59:59.999Z"),
      }
    );

    // Feb 2026 expenses for User A: Food = 6000, Legacy missing/null = 4000 -> total 10000
    const tieDate = new Date("2026-02-18T12:00:00.000Z");
    const tieIdLow = new mongoose.Types.ObjectId("650000000000000000000001");
    const tieIdHigh = new mongoose.Types.ObjectId("650000000000000000000002");

    stores.expenseStore.push(
      {
        _id: tieIdLow,
        userId: userA,
        title: "Feb Groceries 1",
        amount: 1000,
        category: "Food",
        date: tieDate,
      },
      {
        _id: tieIdHigh,
        userId: userA,
        title: "Feb Groceries 2",
        amount: 1000,
        category: "Food",
        date: tieDate,
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        title: "Feb Dinner",
        amount: 1000,
        category: "Food",
        date: new Date("2026-02-10T10:00:00.000Z"),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        title: "Feb Lunch",
        amount: 1000,
        category: "Food",
        date: new Date("2026-02-11T10:00:00.000Z"),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        title: "Feb Snacks",
        amount: 2000,
        category: "Food",
        date: new Date("2026-02-12T10:00:00.000Z"),
      },
      // Legacy expenses with missing & empty category -> treated as "Other"
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        title: "Legacy Expense A",
        amount: 2500,
        date: new Date("2026-02-13T10:00:00.000Z"),
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        title: "Legacy Expense B",
        amount: 1500,
        category: "",
        date: new Date("2026-02-14T10:00:00.000Z"),
      }
    );

    // Current-month budgets for User A
    stores.budgetStore.push(
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        category: "Food",
        amount: 5000,
        month: 2,
        year: 2026,
      },
      {
        _id: new mongoose.Types.ObjectId(),
        userId: userA,
        category: "Other",
        amount: 5000,
        month: 2,
        year: 2026,
      }
    );

    // Savings goal for User A (must remain independent of cashflow)
    stores.savingsStore.push({
      _id: new mongoose.Types.ObjectId(),
      userId: userA,
      title: "Emergency Fund",
      targetAmount: 50000,
      currentAmount: 15000,
      createdAt: new Date("2026-02-05T00:00:00.000Z"),
    });

    // User B data (must be completely isolated)
    stores.incomeStore.push({
      _id: new mongoose.Types.ObjectId(),
      userId: userB,
      title: "User B Income",
      amount: 999999,
      source: "Salary",
      date: new Date("2026-02-19T10:00:00.000Z"),
    });
    stores.expenseStore.push({
      _id: new mongoose.Types.ObjectId(),
      userId: userB,
      title: "User B Expense",
      amount: 88888,
      category: "Food",
      date: new Date("2026-02-19T10:00:00.000Z"),
    });
    stores.budgetStore.push({
      _id: new mongoose.Types.ObjectId(),
      userId: userB,
      category: "Food",
      amount: 1000,
      month: 2,
      year: 2026,
    });
    stores.savingsStore.push({
      _id: new mongoose.Types.ObjectId(),
      userId: userB,
      title: "User B Goal",
      targetAmount: 1000,
      currentAmount: 500,
      createdAt: new Date("2026-02-19T00:00:00.000Z"),
    });

    const res = await invokeApp(app, {
      method: "GET",
      url: "/api/summary",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(res.status, 200);

    // Totals: Income = 10k + 20k + 40k + 50k = 120,000; Expenses = 5k + 6k + 12k + 10k = 33,000
    assert.deepEqual(res.body.overview, {
      totalIncome: 120000,
      totalExpenses: 33000,
      currentBalance: 87000,
      monthlyIncome: 50000,
      monthlyExpenses: 10000,
      monthlySavings: 40000,
      month: 2,
      year: 2026,
    });

    // 6-month trend chronological with year rollover & zero-activity months
    assert.deepEqual(res.body.monthlyTrends, [
      { month: 9, year: 2025, label: "Sep 2025", income: 20000, expenses: 0 },
      { month: 10, year: 2025, label: "Oct 2025", income: 0, expenses: 0 },
      { month: 11, year: 2025, label: "Nov 2025", income: 0, expenses: 6000 },
      { month: 12, year: 2025, label: "Dec 2025", income: 0, expenses: 0 },
      { month: 1, year: 2026, label: "Jan 2026", income: 40000, expenses: 12000 },
      { month: 2, year: 2026, label: "Feb 2026", income: 50000, expenses: 10000 },
    ]);

    // Category breakdown for current month (Feb 2026) with legacy "Other"
    assert.deepEqual(res.body.categoryBreakdown, [
      { category: "Food", total: 6000, percentage: 60 },
      { category: "Other", total: 4000, percentage: 40 },
    ]);

    // Recent transactions: capped at 10, newest-first, deterministic _id tie-breaker, no User B items
    assert.equal(res.body.recentTransactions.length, 10);
    assert.equal(
      res.body.recentTransactions.some((t) => t.title.includes("User B")),
      false
    );
    assert.equal(res.body.recentTransactions[0].title, "Feb Groceries 2");
    assert.equal(res.body.recentTransactions[1].title, "Feb Groceries 1");
    assert.equal(res.body.recentTransactions[2].title, "Legacy Expense B");
    assert.equal(res.body.recentTransactions[2].categoryOrSource, "Other");

    // Current-month budgets
    assert.equal(res.body.budgets.length, 2);
    const foodBudget = res.body.budgets.find((b) => b.category === "Food");
    const otherBudget = res.body.budgets.find((b) => b.category === "Other");
    assert.equal(foodBudget.spent, 6000);
    assert.equal(foodBudget.remaining, -1000);
    assert.equal(foodBudget.percentUsed, 120);
    assert.equal(otherBudget.spent, 4000);
    assert.equal(otherBudget.remaining, 1000);
    assert.equal(otherBudget.percentUsed, 80);

    // Savings goals
    assert.equal(res.body.savingsGoals.length, 1);
    assert.equal(res.body.savingsGoals[0].title, "Emergency Fund");
    assert.equal(res.body.savingsGoals[0].remainingAmount, 35000);
    assert.equal(res.body.savingsGoals[0].progressPercent, 30);
  } finally {
    stores.restore();
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
  }
});
