const test = require("node:test");
const assert = require("node:assert/strict");
const { PassThrough } = require("node:stream");
const http = require("node:http");
const mongoose = require("mongoose");

const { createApp } = require("../server");
const { createSummaryRouter } = require("../routes/summary");
const User = require("../models/User");
const Expense = require("../models/Expense");
const Income = require("../models/Income");
const Budget = require("../models/Budget");
const Savings = require("../models/Savings");

const TEST_MONGO_URI = process.env.TEST_MONGO_URI;
if (!TEST_MONGO_URI) {
  throw new Error(
    "TEST_MONGO_URI must be set to run real MongoDB integration tests."
  );
}
if (
  process.env.MONGO_URI &&
  TEST_MONGO_URI.trim() === process.env.MONGO_URI.trim()
) {
  throw new Error(
    "Refusing to run integration tests against production MONGO_URI."
  );
}

const invokeApp = (app, { method = "GET", url = "/", headers = {}, rawBody } = {}) =>
  new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = "127.0.0.1";

    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.originalUrl = url;
    req.headers = { ...headers };
    req.ip = "127.0.0.1";

    if (rawBody !== undefined) {
      const buf = Buffer.from(rawBody);
      if (!req.headers["content-type"]) {
        req.headers["content-type"] = "application/json";
      }
      req.headers["content-length"] = String(buf.length);
      req.push(buf);
    }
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

const createdUserIds = [];

test.before(async () => {
  process.env.JWT_SECRET = process.env.JWT_SECRET || "integration-test-jwt-secret";
  await mongoose.connect(TEST_MONGO_URI);
  await Promise.all([
    User.syncIndexes(),
    Expense.syncIndexes(),
    Income.syncIndexes(),
    Budget.syncIndexes(),
    Savings.syncIndexes(),
  ]);
});

test.after(async () => {
  if (createdUserIds.length > 0) {
    await Promise.all([
      Expense.deleteMany({ userId: { $in: createdUserIds } }),
      Income.deleteMany({ userId: { $in: createdUserIds } }),
      Budget.deleteMany({ userId: { $in: createdUserIds } }),
      Savings.deleteMany({ userId: { $in: createdUserIds } }),
      User.deleteMany({ _id: { $in: createdUserIds } }),
    ]);
  }
  await mongoose.disconnect();
});

test("Real MongoDB Integration: Auth, CRUD, legacy Other, Budget unique index & aggregations, Savings, Summary, and isolation", async () => {
  const summaryRouter = createSummaryRouter({
    getNow: () => new Date("2026-02-20T12:00:00.000Z"),
  });
  const app = createApp({
    allowedOrigins: ["http://localhost:3000"],
    summaryRouter,
  });

  // 1. Register & login User A and User B
  const regA = await invokeApp(app, {
    method: "POST",
    url: "/api/auth/register",
    rawBody: JSON.stringify({
      name: "Alice Integration",
      email: "alice.int@example.com",
      password: "Password1",
    }),
  });
  assert.equal(regA.status, 201);

  const regB = await invokeApp(app, {
    method: "POST",
    url: "/api/auth/register",
    rawBody: JSON.stringify({
      name: "Bob Integration",
      email: "bob.int@example.com",
      password: "Password1",
    }),
  });
  assert.equal(regB.status, 201);

  const userADoc = await User.findOne({ email: "alice.int@example.com" });
  const userBDoc = await User.findOne({ email: "bob.int@example.com" });
  assert.ok(userADoc);
  assert.ok(userBDoc);
  createdUserIds.push(userADoc._id, userBDoc._id);

  // Verify password was hashed (not stored in plaintext)
  assert.notEqual(userADoc.password, "Password1");
  assert.ok(userADoc.password.startsWith("$2"));

  const loginA = await invokeApp(app, {
    method: "POST",
    url: "/api/auth/login",
    rawBody: JSON.stringify({
      email: "alice.int@example.com",
      password: "Password1",
    }),
  });
  assert.equal(loginA.status, 200);
  const tokenA = loginA.body.token;

  const loginB = await invokeApp(app, {
    method: "POST",
    url: "/api/auth/login",
    rawBody: JSON.stringify({
      email: "bob.int@example.com",
      password: "Password1",
    }),
  });
  assert.equal(loginB.status, 200);
  const tokenB = loginB.body.token;

  // 2. Zero-activity summary for User A
  const emptySummary = await invokeApp(app, {
    method: "GET",
    url: "/api/summary",
    headers: { authorization: `Bearer ${tokenA}` },
  });
  assert.equal(emptySummary.status, 200);
  assert.equal(emptySummary.body.overview.totalIncome, 0);
  assert.deepEqual(emptySummary.body.categoryBreakdown, []);
  assert.equal(emptySummary.body.monthlyTrends.length, 6);

  // 3. Insert legacy expense directly into MongoDB without category field
  await Expense.collection.insertOne({
    userId: userADoc._id,
    title: "Legacy Expense",
    amount: 400,
    date: new Date("2026-02-10T10:00:00.000Z"),
  });

  // Month boundary expenses + categorized expenses
  const expJan = await invokeApp(app, {
    method: "POST",
    url: "/api/expenses",
    headers: { authorization: `Bearer ${tokenA}` },
    rawBody: JSON.stringify({
      title: "Jan End Rent",
      amount: 10000,
      category: "Housing",
      date: "2026-01-31T23:59:59.999Z",
    }),
  });
  assert.equal(expJan.status, 201);

  const expFeb = await invokeApp(app, {
    method: "POST",
    url: "/api/expenses",
    headers: { authorization: `Bearer ${tokenA}` },
    rawBody: JSON.stringify({
      title: "Feb Groceries",
      amount: 1600,
      category: "Food",
      date: "2026-02-01T00:00:00.000Z",
      notes: "Supermarket",
    }),
  });
  assert.equal(expFeb.status, 201);

  // User B expense (isolated)
  const expB = await invokeApp(app, {
    method: "POST",
    url: "/api/expenses",
    headers: { authorization: `Bearer ${tokenB}` },
    rawBody: JSON.stringify({
      title: "Bob Expense",
      amount: 9000,
      category: "Food",
      date: "2026-02-15T10:00:00.000Z",
    }),
  });
  assert.equal(expB.status, 201);

  // Legacy category filter & normalization
  const otherList = await invokeApp(app, {
    method: "GET",
    url: "/api/expenses?category=Other",
    headers: { authorization: `Bearer ${tokenA}` },
  });
  assert.equal(otherList.status, 200);
  assert.equal(otherList.body.length, 1);
  assert.equal(otherList.body[0].category, "Other");

  // 4. Income CRUD + year-rollover trend data (Sep 2025 & Feb 2026)
  const incSep = await invokeApp(app, {
    method: "POST",
    url: "/api/income",
    headers: { authorization: `Bearer ${tokenA}` },
    rawBody: JSON.stringify({
      title: "Sep Freelance",
      amount: 20000,
      source: "Freelancing",
      date: "2025-09-15T12:00:00.000Z",
    }),
  });
  assert.equal(incSep.status, 201);

  const incFeb = await invokeApp(app, {
    method: "POST",
    url: "/api/income",
    headers: { authorization: `Bearer ${tokenA}` },
    rawBody: JSON.stringify({
      title: "Feb Salary",
      amount: 50000,
      source: "Salary",
      date: "2026-02-01T08:00:00.000Z",
    }),
  });
  assert.equal(incFeb.status, 201);

  // Cross-user isolation on expense & income
  const crossExp = await invokeApp(app, {
    method: "DELETE",
    url: `/api/expenses/${expB.body._id}`,
    headers: { authorization: `Bearer ${tokenA}` },
  });
  assert.equal(crossExp.status, 404);

  // 5. Real MongoDB Budget unique compound index & aggregation spending
  const bFood = await invokeApp(app, {
    method: "POST",
    url: "/api/budgets",
    headers: { authorization: `Bearer ${tokenA}` },
    rawBody: JSON.stringify({
      category: "Food",
      amount: 1500,
      month: 2,
      year: 2026,
    }),
  });
  assert.equal(bFood.status, 201);
  assert.equal(bFood.body.spent, 1600);
  assert.equal(bFood.body.remaining, -100);
  assert.equal(bFood.body.percentUsed, 106.67);

  const bOther = await invokeApp(app, {
    method: "POST",
    url: "/api/budgets",
    headers: { authorization: `Bearer ${tokenA}` },
    rawBody: JSON.stringify({
      category: "Other",
      amount: 500,
      month: 2,
      year: 2026,
    }),
  });
  assert.equal(bOther.status, 201);
  assert.equal(bOther.body.spent, 400);
  assert.equal(bOther.body.percentUsed, 80);

  // Duplicate budget rejected via route + verify raw Mongoose unique index rejects duplicate at DB level
  const dupViaApi = await invokeApp(app, {
    method: "POST",
    url: "/api/budgets",
    headers: { authorization: `Bearer ${tokenA}` },
    rawBody: JSON.stringify({
      category: "Food",
      amount: 2000,
      month: 2,
      year: 2026,
    }),
  });
  assert.equal(dupViaApi.status, 409);

  await assert.rejects(
    () =>
      Budget.create({
        userId: userADoc._id,
        category: "Food",
        amount: 2000,
        month: 2,
        year: 2026,
      }),
    (err) => err.code === 11000
  );

  // 6. Savings goal (independent of totals)
  const goal = await invokeApp(app, {
    method: "POST",
    url: "/api/savings",
    headers: { authorization: `Bearer ${tokenA}` },
    rawBody: JSON.stringify({
      title: "Emergency Fund",
      targetAmount: 100000,
      currentAmount: 25000,
      targetDate: "2026-12-31",
    }),
  });
  assert.equal(goal.status, 201);
  assert.equal(goal.body.remainingAmount, 75000);
  assert.equal(goal.body.progressPercent, 25);

  // 7. Real MongoDB $facet Summary verification
  const summaryRes = await invokeApp(app, {
    method: "GET",
    url: "/api/summary",
    headers: { authorization: `Bearer ${tokenA}` },
  });
  assert.equal(summaryRes.status, 200);
  assert.deepEqual(summaryRes.body.overview, {
    totalIncome: 70000,
    totalExpenses: 12000,
    currentBalance: 58000,
    monthlyIncome: 50000,
    monthlyExpenses: 2000,
    monthlySavings: 48000,
    month: 2,
    year: 2026,
  });
  assert.deepEqual(summaryRes.body.monthlyTrends, [
    { month: 9, year: 2025, label: "Sep 2025", income: 20000, expenses: 0 },
    { month: 10, year: 2025, label: "Oct 2025", income: 0, expenses: 0 },
    { month: 11, year: 2025, label: "Nov 2025", income: 0, expenses: 0 },
    { month: 12, year: 2025, label: "Dec 2025", income: 0, expenses: 0 },
    { month: 1, year: 2026, label: "Jan 2026", income: 0, expenses: 10000 },
    { month: 2, year: 2026, label: "Feb 2026", income: 50000, expenses: 2000 },
  ]);
  assert.deepEqual(summaryRes.body.categoryBreakdown, [
    { category: "Food", total: 1600, percentage: 80 },
    { category: "Other", total: 400, percentage: 20 },
  ]);
  assert.equal(summaryRes.body.budgets.length, 2);
  assert.equal(summaryRes.body.savingsGoals.length, 1);

  // Mutate expense category Food -> Other and verify real MongoDB budget + summary recalculation
  await invokeApp(app, {
    method: "PUT",
    url: `/api/expenses/${expFeb.body._id}`,
    headers: { authorization: `Bearer ${tokenA}` },
    rawBody: JSON.stringify({ category: "Other" }),
  });

  const budgetsAfterMove = await invokeApp(app, {
    method: "GET",
    url: "/api/budgets?month=2&year=2026",
    headers: { authorization: `Bearer ${tokenA}` },
  });
  assert.equal(budgetsAfterMove.status, 200);
  assert.equal(budgetsAfterMove.body.find((b) => b.category === "Food").spent, 0);
  assert.equal(budgetsAfterMove.body.find((b) => b.category === "Other").spent, 2000);
});
