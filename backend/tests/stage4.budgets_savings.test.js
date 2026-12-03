const test = require("node:test");
const assert = require("node:assert/strict");
const { PassThrough } = require("node:stream");
const http = require("node:http");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const { createApp } = require("../server");
const Budget = require("../models/Budget");
const Savings = require("../models/Savings");
const Expense = require("../models/Expense");
const Income = require("../models/Income");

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

const matchesQuery = (doc, query) => {
  for (const [key, cond] of Object.entries(query)) {
    if (key === "$or") {
      if (!cond.some((sub) => matchesQuery(doc, sub))) return false;
      continue;
    }
    if (key === "userId" || key === "_id") {
      if (cond && typeof cond === "object" && "$ne" in cond) {
        if (doc[key] && doc[key].toString() === cond.$ne.toString()) return false;
        continue;
      }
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

const setupStores = () => {
  const budgetStore = [];
  const savingsStore = [];
  const expenseStore = [];
  const incomeStore = [];

  const orig = {
    bFind: Budget.find,
    bFindOne: Budget.findOne,
    bSave: Budget.prototype.save,
    bUpdate: Budget.findOneAndUpdate,
    bDelete: Budget.findOneAndDelete,
    sFind: Savings.find,
    sSave: Savings.prototype.save,
    sUpdate: Savings.findOneAndUpdate,
    sDelete: Savings.findOneAndDelete,
    eFind: Expense.find,
    eSave: Expense.prototype.save,
    eUpdate: Expense.findOneAndUpdate,
    eDelete: Expense.findOneAndDelete,
    eAgg: Expense.aggregate,
    iFind: Income.find,
    iSave: Income.prototype.save,
  };

  Budget.find = (query) => ({
    sort: async (sortSpec = {}) => {
      const list = budgetStore.filter((d) => matchesQuery(d, query));
      return list.sort((a, b) => {
        if (sortSpec.year && b.year !== a.year) return (b.year - a.year) * (sortSpec.year < 0 ? 1 : -1);
        if (sortSpec.month && b.month !== a.month) return (b.month - a.month) * (sortSpec.month < 0 ? 1 : -1);
        if (sortSpec.category) return a.category.localeCompare(b.category);
        return 0;
      });
    },
  });
  Budget.findOne = async (query) =>
    budgetStore.find((d) => matchesQuery(d, query)) || null;
  Budget.prototype.save = async function () {
    const plain = this.toObject();
    const dup = budgetStore.some(
      (b) =>
        b.userId.toString() === plain.userId.toString() &&
        b.category === plain.category &&
        b.month === plain.month &&
        b.year === plain.year
    );
    if (dup) {
      const err = new Error("E11000 duplicate key error");
      err.code = 11000;
      throw err;
    }
    budgetStore.push(plain);
    return this;
  };
  Budget.findOneAndUpdate = async (filter, update) => {
    const idx = budgetStore.findIndex((d) => matchesQuery(d, filter));
    if (idx === -1) return null;
    budgetStore[idx] = { ...budgetStore[idx], ...update };
    return budgetStore[idx];
  };
  Budget.findOneAndDelete = async (filter) => {
    const idx = budgetStore.findIndex((d) => matchesQuery(d, filter));
    if (idx === -1) return null;
    const [removed] = budgetStore.splice(idx, 1);
    return removed;
  };

  Savings.find = (query) => ({
    sort: async () =>
      [...savingsStore.filter((d) => matchesQuery(d, query))].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      ),
  });
  Savings.prototype.save = async function () {
    const plain = this.toObject();
    savingsStore.push(plain);
    return this;
  };
  Savings.findOneAndUpdate = async (filter, update) => {
    const idx = savingsStore.findIndex((d) => matchesQuery(d, filter));
    if (idx === -1) return null;
    const next = { ...savingsStore[idx] };
    if (update.$set) Object.assign(next, update.$set);
    if (update.$unset) {
      for (const key of Object.keys(update.$unset)) {
        delete next[key];
      }
    }
    savingsStore[idx] = next;
    return savingsStore[idx];
  };
  Savings.findOneAndDelete = async (filter) => {
    const idx = savingsStore.findIndex((d) => matchesQuery(d, filter));
    if (idx === -1) return null;
    const [removed] = savingsStore.splice(idx, 1);
    return removed;
  };

  Expense.find = (query) => ({
    sort: async () => expenseStore.filter((d) => matchesQuery(d, query)),
  });
  Expense.prototype.save = async function () {
    const plain = this.toObject();
    expenseStore.push(plain);
    return this;
  };
  Expense.findOneAndUpdate = async (filter, update) => {
    const idx = expenseStore.findIndex((d) => matchesQuery(d, filter));
    if (idx === -1) return null;
    expenseStore[idx] = { ...expenseStore[idx], ...update };
    return expenseStore[idx];
  };
  Expense.findOneAndDelete = async (filter) => {
    const idx = expenseStore.findIndex((d) => matchesQuery(d, filter));
    if (idx === -1) return null;
    const [removed] = expenseStore.splice(idx, 1);
    return removed;
  };
  Expense.aggregate = async (pipeline) => {
    const matchStage = pipeline.find((s) => s.$match).$match;
    const matched = expenseStore.filter((doc) => matchesQuery(doc, matchStage));
    const groups = new Map();
    for (const doc of matched) {
      const dt = new Date(doc.date);
      const month = dt.getUTCMonth() + 1;
      const year = dt.getUTCFullYear();
      const category = doc.category ? doc.category : "Other";
      const key = `${year}-${month}-${category}`;
      if (!groups.has(key)) {
        groups.set(key, { _id: { category, month, year }, spent: 0 });
      }
      groups.get(key).spent += Number(doc.amount);
    }
    return Array.from(groups.values());
  };

  Income.find = (query) => ({
    sort: async () => incomeStore.filter((d) => matchesQuery(d, query)),
  });
  Income.prototype.save = async function () {
    const plain = this.toObject();
    incomeStore.push(plain);
    return this;
  };

  return {
    budgetStore,
    savingsStore,
    expenseStore,
    incomeStore,
    restore() {
      Budget.find = orig.bFind;
      Budget.findOne = orig.bFindOne;
      Budget.prototype.save = orig.bSave;
      Budget.findOneAndUpdate = orig.bUpdate;
      Budget.findOneAndDelete = orig.bDelete;
      Savings.find = orig.sFind;
      Savings.prototype.save = orig.sSave;
      Savings.findOneAndUpdate = orig.sUpdate;
      Savings.findOneAndDelete = orig.sDelete;
      Expense.find = orig.eFind;
      Expense.prototype.save = orig.eSave;
      Expense.findOneAndUpdate = orig.eUpdate;
      Expense.findOneAndDelete = orig.eDelete;
      Expense.aggregate = orig.eAgg;
      Income.find = orig.iFind;
      Income.prototype.save = orig.iSave;
    },
  };
};

test("Stage 4: Budget CRUD, duplicate prevention (409), UTC spending accuracy, legacy Other, and isolation", async () => {
  const prevJwt = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "stage4-test-secret";
  const stores = setupStores();

  try {
    const app = createApp({ allowedOrigins: ["http://localhost:3000"] });
    const userA = new mongoose.Types.ObjectId();
    const userB = new mongoose.Types.ObjectId();
    const tokenA = jwt.sign({ id: userA.toString() }, process.env.JWT_SECRET);
    const tokenB = jwt.sign({ id: userB.toString() }, process.env.JWT_SECRET);

    // Unauthenticated rejected
    const unauth = await invokeApp(app, { method: "GET", url: "/api/budgets" });
    assert.equal(unauth.status, 401);

    // Validation failures
    const badBudget = await invokeApp(app, {
      method: "POST",
      url: "/api/budgets",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ category: "Food", amount: 0, month: 2, year: 2026 }),
    });
    assert.equal(badBudget.status, 400);

    // Legacy expense without category in Feb 2026 + month-boundary expenses
    stores.expenseStore.push({
      _id: new mongoose.Types.ObjectId(),
      userId: userA,
      title: "Legacy Misc",
      amount: 300,
      date: new Date("2026-02-10T10:00:00.000Z"),
    });

    const foodExp = await invokeApp(app, {
      method: "POST",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({
        title: "Feb End Dinner",
        amount: 900,
        category: "Food",
        date: "2026-02-28T23:59:59.999Z",
      }),
    });
    assert.equal(foodExp.status, 201);

    // March 1 UTC expense must NOT count in Feb 2026 budget
    await invokeApp(app, {
      method: "POST",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({
        title: "March Breakfast",
        amount: 400,
        category: "Food",
        date: "2026-03-01T00:00:00.000Z",
      }),
    });

    // User B Feb Food expense must NOT count in User A budget
    await invokeApp(app, {
      method: "POST",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${tokenB}` },
      rawBody: JSON.stringify({
        title: "User B Lunch",
        amount: 5000,
        category: "Food",
        date: "2026-02-15T12:00:00.000Z",
      }),
    });

    // Create Food and Other budgets for Feb 2026
    const bFood = await invokeApp(app, {
      method: "POST",
      url: "/api/budgets",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({
        category: "Food",
        amount: 1000,
        month: 2,
        year: 2026,
      }),
    });
    assert.equal(bFood.status, 201);
    assert.equal(bFood.body.spent, 900);
    assert.equal(bFood.body.remaining, 100);
    assert.equal(bFood.body.percentUsed, 90);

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
    assert.equal(bOther.body.spent, 300);
    assert.equal(bOther.body.remaining, 200);
    assert.equal(bOther.body.percentUsed, 60);

    // Duplicate budget rejected with 409
    const dupBudget = await invokeApp(app, {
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
    assert.equal(dupBudget.status, 409);

    // MongoDB 11000 duplicate-key error handled gracefully with 409
    const origFindOne = Budget.findOne;
    Budget.findOne = async () => null;
    const dup11000 = await invokeApp(app, {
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
    Budget.findOne = origFindOne;
    assert.equal(dup11000.status, 409);

    // Different user CAN create Food budget for Feb 2026
    const bUserB = await invokeApp(app, {
      method: "POST",
      url: "/api/budgets",
      headers: { authorization: `Bearer ${tokenB}` },
      rawBody: JSON.stringify({
        category: "Food",
        amount: 4000,
        month: 2,
        year: 2026,
      }),
    });
    assert.equal(bUserB.status, 201);
    assert.equal(bUserB.body.spent, 5000);
    assert.equal(bUserB.body.remaining, -1000);
    assert.equal(bUserB.body.percentUsed, 125);

    // Cross-user update & delete rejected with 404
    const crossUpdate = await invokeApp(app, {
      method: "PUT",
      url: `/api/budgets/${bUserB.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ amount: 100 }),
    });
    assert.equal(crossUpdate.status, 404);

    const crossDelete = await invokeApp(app, {
      method: "DELETE",
      url: `/api/budgets/${bUserB.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(crossDelete.status, 404);

    // Changing expense category from Food -> Other updates BOTH budgets' spending
    await invokeApp(app, {
      method: "PUT",
      url: `/api/expenses/${foodExp.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ category: "Other" }),
    });

    const febBudgetsAfterMove = await invokeApp(app, {
      method: "GET",
      url: "/api/budgets?month=2&year=2026",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(febBudgetsAfterMove.status, 200);
    const updatedFood = febBudgetsAfterMove.body.find((b) => b.category === "Food");
    const updatedOther = febBudgetsAfterMove.body.find((b) => b.category === "Other");
    assert.equal(updatedFood.spent, 0);
    assert.equal(updatedFood.remaining, 1000);
    assert.equal(updatedOther.spent, 1200);
    assert.equal(updatedOther.remaining, -700);
    assert.equal(updatedOther.percentUsed, 240);

    // Deleting expense updates budget spending back down
    await invokeApp(app, {
      method: "DELETE",
      url: `/api/expenses/${foodExp.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    const febBudgetsAfterDelete = await invokeApp(app, {
      method: "GET",
      url: "/api/budgets?month=2&year=2026",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    const otherAfterDelete = febBudgetsAfterDelete.body.find(
      (b) => b.category === "Other"
    );
    assert.equal(otherAfterDelete.spent, 300);

    // Update & delete budget
    const updBudget = await invokeApp(app, {
      method: "PUT",
      url: `/api/budgets/${bFood.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ amount: 2500 }),
    });
    assert.equal(updBudget.status, 200);
    assert.equal(updBudget.body.amount, 2500);

    const delBudget = await invokeApp(app, {
      method: "DELETE",
      url: `/api/budgets/${bFood.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(delBudget.status, 200);
  } finally {
    stores.restore();
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
  }
});

test("Stage 4: Savings CRUD, validation, progress math, isolation, and independence from transactions", async () => {
  const prevJwt = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "stage4-test-secret";
  const stores = setupStores();

  try {
    const app = createApp({ allowedOrigins: ["http://localhost:3000"] });
    const userA = new mongoose.Types.ObjectId();
    const userB = new mongoose.Types.ObjectId();
    const tokenA = jwt.sign({ id: userA.toString() }, process.env.JWT_SECRET);
    const tokenB = jwt.sign({ id: userB.toString() }, process.env.JWT_SECRET);

    // Unauthenticated rejected
    const unauth = await invokeApp(app, { method: "GET", url: "/api/savings" });
    assert.equal(unauth.status, 401);

    // Negative / invalid amounts rejected
    const negCurrent = await invokeApp(app, {
      method: "POST",
      url: "/api/savings",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({
        title: "Vacation",
        targetAmount: 50000,
        currentAmount: -10,
      }),
    });
    assert.equal(negCurrent.status, 400);

    const zeroTarget = await invokeApp(app, {
      method: "POST",
      url: "/api/savings",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({
        title: "Vacation",
        targetAmount: 0,
        currentAmount: 100,
      }),
    });
    assert.equal(zeroTarget.status, 400);

    // Create goal
    const created = await invokeApp(app, {
      method: "POST",
      url: "/api/savings",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({
        title: "Emergency Fund",
        targetAmount: 100000,
        currentAmount: 25000,
        targetDate: "2026-12-31",
        notes: "6 months runway",
      }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.remainingAmount, 75000);
    assert.equal(created.body.progressPercent, 25);

    // Creating income & expense does NOT alter savings goal, and savings goal does NOT alter income/expenses
    await invokeApp(app, {
      method: "POST",
      url: "/api/income",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ title: "Salary", amount: 60000, source: "Salary" }),
    });
    await invokeApp(app, {
      method: "POST",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ title: "Rent", amount: 15000, category: "Housing" }),
    });
    assert.equal(stores.incomeStore.length, 1);
    assert.equal(stores.expenseStore.length, 1);

    const listAfterTx = await invokeApp(app, {
      method: "GET",
      url: "/api/savings",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(listAfterTx.status, 200);
    assert.equal(listAfterTx.body[0].currentAmount, 25000);

    // Update current saved amount & clear optional targetDate
    const updated = await invokeApp(app, {
      method: "PUT",
      url: `/api/savings/${created.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ currentAmount: 60000, targetDate: "" }),
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.body.remainingAmount, 40000);
    assert.equal(updated.body.progressPercent, 60);
    assert.equal(updated.body.targetDate, undefined);

    // Income and expense stores untouched by savings update
    assert.equal(stores.incomeStore.length, 1);
    assert.equal(stores.expenseStore.length, 1);

    // Cross-user isolation
    const crossList = await invokeApp(app, {
      method: "GET",
      url: "/api/savings",
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(crossList.status, 200);
    assert.equal(crossList.body.length, 0);

    const crossUpdate = await invokeApp(app, {
      method: "PUT",
      url: `/api/savings/${created.body._id}`,
      headers: { authorization: `Bearer ${tokenB}` },
      rawBody: JSON.stringify({ currentAmount: 0 }),
    });
    assert.equal(crossUpdate.status, 404);

    const crossDelete = await invokeApp(app, {
      method: "DELETE",
      url: `/api/savings/${created.body._id}`,
      headers: { authorization: `Bearer ${tokenB}` },
    });
    assert.equal(crossDelete.status, 404);

    // Owner delete
    const ownDelete = await invokeApp(app, {
      method: "DELETE",
      url: `/api/savings/${created.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(ownDelete.status, 200);
  } finally {
    stores.restore();
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
  }
});
