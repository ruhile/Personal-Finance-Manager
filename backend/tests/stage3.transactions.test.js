const test = require("node:test");
const assert = require("node:assert/strict");
const { PassThrough } = require("node:stream");
const http = require("node:http");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const { createApp } = require("../server");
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
      if (!doc[key] || doc[key].toString() !== cond.toString()) return false;
      continue;
    }
    if (key === "date" && cond && typeof cond === "object") {
      const t = new Date(doc.date).getTime();
      if (cond.$gte && t < new Date(cond.$gte).getTime()) return false;
      if (cond.$lte && t > new Date(cond.$lte).getTime()) return false;
      continue;
    }
    if (cond && typeof cond === "object" && "$exists" in cond) {
      const exists = Object.prototype.hasOwnProperty.call(doc, key) && doc[key] !== undefined;
      if (cond.$exists !== exists) return false;
      continue;
    }
    if (doc[key] !== cond) return false;
  }
  return true;
};

const sortDocs = (docs, sortSpec = {}) => {
  const copy = [...docs];
  copy.sort((a, b) => {
    if (sortSpec.date) {
      const diff = new Date(b.date).getTime() - new Date(a.date).getTime();
      if (diff !== 0) return sortSpec.date < 0 ? diff : -diff;
    }
    if (sortSpec._id) {
      const cmp = String(b._id).localeCompare(String(a._id));
      return sortSpec._id < 0 ? cmp : -cmp;
    }
    return 0;
  });
  return copy;
};

const setupModelStubs = () => {
  const expenseStore = [];
  const incomeStore = [];

  const orig = {
    expFind: Expense.find,
    expSave: Expense.prototype.save,
    expUpdate: Expense.findOneAndUpdate,
    expDelete: Expense.findOneAndDelete,
    incFind: Income.find,
    incSave: Income.prototype.save,
    incUpdate: Income.findOneAndUpdate,
    incDelete: Income.findOneAndDelete,
  };

  Expense.find = (query) => ({
    sort: async (sortSpec) =>
      sortDocs(
        expenseStore.filter((d) => matchesQuery(d, query)),
        sortSpec
      ),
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

  Income.find = (query) => ({
    sort: async (sortSpec) =>
      sortDocs(
        incomeStore.filter((d) => matchesQuery(d, query)),
        sortSpec
      ),
  });
  Income.prototype.save = async function () {
    const plain = this.toObject();
    incomeStore.push(plain);
    return this;
  };
  Income.findOneAndUpdate = async (filter, update) => {
    const idx = incomeStore.findIndex((d) => matchesQuery(d, filter));
    if (idx === -1) return null;
    incomeStore[idx] = { ...incomeStore[idx], ...update };
    return incomeStore[idx];
  };
  Income.findOneAndDelete = async (filter) => {
    const idx = incomeStore.findIndex((d) => matchesQuery(d, filter));
    if (idx === -1) return null;
    const [removed] = incomeStore.splice(idx, 1);
    return removed;
  };

  return {
    expenseStore,
    incomeStore,
    restore() {
      Expense.find = orig.expFind;
      Expense.prototype.save = orig.expSave;
      Expense.findOneAndUpdate = orig.expUpdate;
      Expense.findOneAndDelete = orig.expDelete;
      Income.find = orig.incFind;
      Income.prototype.save = orig.incSave;
      Income.findOneAndUpdate = orig.incUpdate;
      Income.findOneAndDelete = orig.incDelete;
    },
  };
};

test("Stage 3: Expense CRUD, legacy category fallback, filtering, sorting, and isolation", async () => {
  const prevJwt = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "stage3-test-secret";
  const stubs = setupModelStubs();

  try {
    const app = createApp({ allowedOrigins: ["http://localhost:3000"] });
    const userA = new mongoose.Types.ObjectId();
    const userB = new mongoose.Types.ObjectId();
    const tokenA = jwt.sign({ id: userA.toString() }, process.env.JWT_SECRET);
    const tokenB = jwt.sign({ id: userB.toString() }, process.env.JWT_SECRET);

    // Unauthenticated rejected
    const unauth = await invokeApp(app, { method: "GET", url: "/api/expenses" });
    assert.equal(unauth.status, 401);

    // Validation checks
    const badCat = await invokeApp(app, {
      method: "POST",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ title: "Lunch", amount: 250, category: "Invalid" }),
    });
    assert.equal(badCat.status, 400);

    const badDate = await invokeApp(app, {
      method: "POST",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ title: "Lunch", amount: 250, date: "invalid-date" }),
    });
    assert.equal(badDate.status, 400);

    const badAmount = await invokeApp(app, {
      method: "POST",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ title: "Lunch", amount: -10, category: "Food" }),
    });
    assert.equal(badAmount.status, 400);

    // Legacy record without category in MongoDB
    const legacyId = new mongoose.Types.ObjectId();
    stubs.expenseStore.push({
      _id: legacyId,
      userId: userA,
      title: "Legacy Expense",
      amount: 99,
      date: new Date("2026-01-31T23:59:59.000Z"),
    });

    // Create categorized expenses around month-end / month-start
    const exp1 = await invokeApp(app, {
      method: "POST",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({
        title: "Groceries",
        amount: 1200,
        category: "Food",
        date: "2026-02-01T00:00:00.000Z",
        notes: "Weekly market",
      }),
    });
    assert.equal(exp1.status, 201);
    assert.equal(exp1.body.category, "Food");
    assert.equal(exp1.body.notes, "Weekly market");

    const exp2 = await invokeApp(app, {
      method: "POST",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({
        title: "Electricity Bill",
        amount: 1800,
        category: "Bills",
        date: "2026-02-28T23:59:59.000Z",
      }),
    });
    assert.equal(exp2.status, 201);

    // User B creates expense
    const expB = await invokeApp(app, {
      method: "POST",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${tokenB}` },
      rawBody: JSON.stringify({
        title: "User B Flight",
        amount: 6000,
        category: "Transportation",
        date: "2026-02-15T10:00:00.000Z",
      }),
    });
    assert.equal(expB.status, 201);

    // GET all for User A -> sorted newest-first, legacy category defaults to "Other", User B excluded
    const listA = await invokeApp(app, {
      method: "GET",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(listA.status, 200);
    assert.equal(listA.body.length, 3);
    assert.deepEqual(
      listA.body.map((e) => e.title),
      ["Electricity Bill", "Groceries", "Legacy Expense"]
    );
    assert.equal(listA.body[2].category, "Other");

    // Filter by category=Other includes legacy expense without category field
    const legacyFilter = await invokeApp(app, {
      method: "GET",
      url: "/api/expenses?category=Other",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(legacyFilter.status, 200);
    assert.equal(legacyFilter.body.length, 1);
    assert.equal(legacyFilter.body[0].title, "Legacy Expense");

    // Filter by date range (inclusive end date)
    const febFilter = await invokeApp(app, {
      method: "GET",
      url: "/api/expenses?startDate=2026-02-01&endDate=2026-02-28",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(febFilter.status, 200);
    assert.equal(febFilter.body.length, 2);

    // Invalid date range rejected
    const badRange = await invokeApp(app, {
      method: "GET",
      url: "/api/expenses?startDate=2026-03-01&endDate=2026-02-01",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(badRange.status, 400);

    // Cross-user update & delete rejected with 404
    const crossUpdate = await invokeApp(app, {
      method: "PUT",
      url: `/api/expenses/${expB.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ title: "Tamper", amount: 1 }),
    });
    assert.equal(crossUpdate.status, 404);

    const crossDelete = await invokeApp(app, {
      method: "DELETE",
      url: `/api/expenses/${expB.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(crossDelete.status, 404);

    // Owner update & delete succeed
    const ownUpdate = await invokeApp(app, {
      method: "PUT",
      url: `/api/expenses/${exp1.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({
        category: "Shopping",
        amount: 1500,
        notes: "Updated note",
      }),
    });
    assert.equal(ownUpdate.status, 200);
    assert.equal(ownUpdate.body.category, "Shopping");
    assert.equal(ownUpdate.body.amount, 1500);

    const ownDelete = await invokeApp(app, {
      method: "DELETE",
      url: `/api/expenses/${exp1.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(ownDelete.status, 200);
  } finally {
    stubs.restore();
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
  }
});

test("Stage 3: Income CRUD, validation, sorting, date filtering, and cross-user isolation", async () => {
  const prevJwt = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "stage3-test-secret";
  const stubs = setupModelStubs();

  try {
    const app = createApp({ allowedOrigins: ["http://localhost:3000"] });
    const userA = new mongoose.Types.ObjectId();
    const userB = new mongoose.Types.ObjectId();
    const tokenA = jwt.sign({ id: userA.toString() }, process.env.JWT_SECRET);
    const tokenB = jwt.sign({ id: userB.toString() }, process.env.JWT_SECRET);

    // Unauthenticated rejected
    const unauth = await invokeApp(app, { method: "GET", url: "/api/income" });
    assert.equal(unauth.status, 401);

    // Validation checks
    const badSource = await invokeApp(app, {
      method: "POST",
      url: "/api/income",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ title: "Pay", amount: 1000, source: "Crypto" }),
    });
    assert.equal(badSource.status, 400);

    const zeroAmount = await invokeApp(app, {
      method: "POST",
      url: "/api/income",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ title: "Pay", amount: 0, source: "Salary" }),
    });
    assert.equal(zeroAmount.status, 400);

    // Create income records (with explicit source and default source)
    const inc1 = await invokeApp(app, {
      method: "POST",
      url: "/api/income",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({
        title: "Jan Salary",
        amount: 50000,
        source: "Salary",
        date: "2026-01-31T12:00:00.000Z",
      }),
    });
    assert.equal(inc1.status, 201);

    const inc2 = await invokeApp(app, {
      method: "POST",
      url: "/api/income",
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({
        title: "Freelance Project",
        amount: 15000,
        date: "2026-02-15T12:00:00.000Z",
        notes: "Client invoice #12",
      }),
    });
    assert.equal(inc2.status, 201);
    assert.equal(inc2.body.source, "Other");

    // User B income
    const incB = await invokeApp(app, {
      method: "POST",
      url: "/api/income",
      headers: { authorization: `Bearer ${tokenB}` },
      rawBody: JSON.stringify({
        title: "User B Salary",
        amount: 80000,
        source: "Salary",
      }),
    });
    assert.equal(incB.status, 201);

    // GET User A sorted newest-first
    const listA = await invokeApp(app, {
      method: "GET",
      url: "/api/income",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(listA.status, 200);
    assert.deepEqual(
      listA.body.map((i) => i.title),
      ["Freelance Project", "Jan Salary"]
    );

    // Date range filter
    const febOnly = await invokeApp(app, {
      method: "GET",
      url: "/api/income?startDate=2026-02-01&endDate=2026-02-28",
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(febOnly.status, 200);
    assert.equal(febOnly.body.length, 1);
    assert.equal(febOnly.body[0].title, "Freelance Project");

    // Cross-user update & delete rejected with 404
    const crossUpdate = await invokeApp(app, {
      method: "PUT",
      url: `/api/income/${incB.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ title: "Stolen", amount: 1 }),
    });
    assert.equal(crossUpdate.status, 404);

    const crossDelete = await invokeApp(app, {
      method: "DELETE",
      url: `/api/income/${incB.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(crossDelete.status, 404);

    // Owner update & delete
    const ownUpdate = await invokeApp(app, {
      method: "PUT",
      url: `/api/income/${inc2.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
      rawBody: JSON.stringify({ source: "Freelancing", amount: 18000 }),
    });
    assert.equal(ownUpdate.status, 200);
    assert.equal(ownUpdate.body.source, "Freelancing");
    assert.equal(ownUpdate.body.amount, 18000);

    const ownDelete = await invokeApp(app, {
      method: "DELETE",
      url: `/api/income/${inc1.body._id}`,
      headers: { authorization: `Bearer ${tokenA}` },
    });
    assert.equal(ownDelete.status, 200);
  } finally {
    stubs.restore();
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
  }
});
