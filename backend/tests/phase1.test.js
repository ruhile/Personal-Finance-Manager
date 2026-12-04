const test = require("node:test");
const assert = require("node:assert/strict");
const { PassThrough } = require("node:stream");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const http = require("node:http");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const { validateEnv, getJwtSecret, getAllowedOrigins } = require("../config/env");
const { createApp, startServer } = require("../server");
const { createAuthRouter } = require("../routes/auth");
const { createAuthLimiter } = require("../middleware/rateLimiter");
const User = require("../models/User");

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
      resolve({
        status: res.statusCode,
        headers: resHeaders,
        text,
        body: json,
      });
    };

    app.handle(req, res, (err) => {
      if (err) reject(err);
    });
  });

test("validateEnv and getJwtSecret require MONGO_URI and JWT_SECRET without fallback", () => {
  const prevMongo = process.env.MONGO_URI;
  const prevJwt = process.env.JWT_SECRET;

  try {
    delete process.env.JWT_SECRET;
    delete process.env.MONGO_URI;

    assert.throws(() => getJwtSecret(), /JWT_SECRET/);
    assert.throws(() => validateEnv(), /MONGO_URI, JWT_SECRET/);

    process.env.MONGO_URI = "mongodb://localhost:27017/test";
    assert.throws(() => validateEnv(), /JWT_SECRET/);

    process.env.JWT_SECRET = "super-strong-test-secret";
    const cfg = validateEnv();
    assert.equal(cfg.jwtSecret, "super-strong-test-secret");
    assert.equal(getJwtSecret(), "super-strong-test-secret");
  } finally {
    if (prevMongo === undefined) delete process.env.MONGO_URI;
    else process.env.MONGO_URI = prevMongo;
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
  }
});

test("server process exits non-zero when JWT_SECRET is missing", () => {
  const backendDir = path.resolve(__dirname, "..");
  // Load server.js in an isolated process without dotenv overwriting a blank JWT_SECRET
  assert.throws(
    () => {
      execFileSync(
        process.execPath,
        [
          "-e",
          "process.env.MONGO_URI='mongodb://127.0.0.1:27017/test'; process.env.JWT_SECRET=''; require('./server').startServer();",
        ],
        { cwd: backendDir, stdio: "pipe" }
      );
    },
    (err) => err.status === 1 && /JWT_SECRET/.test(err.stderr.toString())
  );
});

test("startServer only listens after mongoose.connect succeeds", async () => {
  const prevMongo = process.env.MONGO_URI;
  const prevJwt = process.env.JWT_SECRET;
  const origConnect = mongoose.connect;
  const origExit = process.exit;
  const origListen = http.Server.prototype.listen;

  try {
    process.env.MONGO_URI = "mongodb://localhost:27017/test";
    process.env.JWT_SECRET = "test-secret";

    const events = [];
    let exitCode = null;
    process.exit = (code) => {
      exitCode = code;
    };
    http.Server.prototype.listen = function (port, cb) {
      events.push("listen");
      if (cb) cb();
      return this;
    };

    // Case 1: DB connection fails -> exit(1), never listen
    mongoose.connect = async () => {
      events.push("connect-fail");
      throw new Error("DB down");
    };
    await startServer();
    assert.deepEqual(events, ["connect-fail"]);
    assert.equal(exitCode, 1);

    // Case 2: DB connection succeeds -> listen called after connect
    events.length = 0;
    exitCode = null;
    mongoose.connect = async () => {
      events.push("connect-ok");
    };
    await startServer();
    assert.deepEqual(events, ["connect-ok", "listen"]);
    assert.equal(exitCode, null);
  } finally {
    mongoose.connect = origConnect;
    process.exit = origExit;
    http.Server.prototype.listen = origListen;
    if (prevMongo === undefined) delete process.env.MONGO_URI;
    else process.env.MONGO_URI = prevMongo;
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
  }
});

test("Helmet headers, strict CORS, and centralized JSON error handling", async () => {
  const prevJwt = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "test-secret-value";

  try {
    const app = createApp({ allowedOrigins: ["https://allowed.example.com"] });

    // Allowed origin receives CORS header + Helmet headers
    const allowedRes = await invokeApp(app, {
      method: "GET",
      url: "/api/unknown-route",
      headers: { origin: "https://allowed.example.com" },
    });
    assert.equal(allowedRes.status, 404);
    assert.equal(
      allowedRes.headers["access-control-allow-origin"],
      "https://allowed.example.com"
    );
    assert.equal(allowedRes.headers["x-content-type-options"], "nosniff");
    assert.deepEqual(allowedRes.body, { message: "Route not found" });

    // Disallowed origin receives 403 JSON error
    const blockedRes = await invokeApp(app, {
      method: "GET",
      url: "/api/expenses",
      headers: { origin: "https://evil.example.com" },
    });
    assert.equal(blockedRes.status, 403);
    assert.equal(blockedRes.headers["access-control-allow-origin"], undefined);
    assert.deepEqual(blockedRes.body, { message: "Not allowed by CORS" });

    // Malformed JSON returns 400 JSON error
    const malformedRes = await invokeApp(app, {
      method: "POST",
      url: "/api/auth/login",
      rawBody: '{"email": "a@b.com",',
    });
    assert.equal(malformedRes.status, 400);
    assert.deepEqual(malformedRes.body, { message: "Invalid JSON payload" });

    // Token signed with old "secret" fallback is rejected
    const forgedToken = jwt.sign({ id: "user1" }, "secret");
    const forgedRes = await invokeApp(app, {
      method: "GET",
      url: "/api/expenses",
      headers: { authorization: `Bearer ${forgedToken}` },
    });
    assert.equal(forgedRes.status, 401);
    assert.deepEqual(forgedRes.body, { message: "Invalid or expired token" });
  } finally {
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
  }
});

test("Rate limiting blocks excessive requests on register and login", async () => {
  const prevJwt = process.env.JWT_SECRET;
  const origFindOne = User.findOne;
  process.env.JWT_SECRET = "test-secret-value";
  User.findOne = async () => null;

  try {
    const limiter = createAuthLimiter({ limit: 2, windowMs: 60_000 });
    const testAuthRouter = createAuthRouter(limiter);
    const app = createApp({
      allowedOrigins: ["https://allowed.example.com"],
      authRouter: testAuthRouter,
    });

    const body = JSON.stringify({ email: "alice@example.com", password: "Password1" });

    const r1 = await invokeApp(app, { method: "POST", url: "/api/auth/login", rawBody: body });
    assert.equal(r1.status, 400);

    const r2 = await invokeApp(app, { method: "POST", url: "/api/auth/login", rawBody: body });
    assert.equal(r2.status, 400);

    const r3 = await invokeApp(app, { method: "POST", url: "/api/auth/login", rawBody: body });
    assert.equal(r3.status, 429);
    assert.deepEqual(r3.body, {
      message: "Too many authentication attempts. Please try again later.",
    });

    // Register shares limiter (already exceeded for this IP)
    const regBody = JSON.stringify({
      name: "Alice",
      email: "alice@example.com",
      password: "Password1",
    });
    const r4 = await invokeApp(app, {
      method: "POST",
      url: "/api/auth/register",
      rawBody: regBody,
    });
    assert.equal(r4.status, 429);
  } finally {
    User.findOne = origFindOne;
    if (prevJwt === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevJwt;
  }
});

test("getAllowedOrigins allows localhost in dev and restricts to CLIENT_ORIGIN in production", async () => {
  const prevOrigin = process.env.CLIENT_ORIGIN;
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "development";
    process.env.CLIENT_ORIGIN = "https://app.example.com/";
    const devOrigins = getAllowedOrigins();
    assert.deepEqual(devOrigins, ["https://app.example.com", "http://localhost:3000"]);

    const devApp = createApp({ allowedOrigins: devOrigins });
    const devLocalRes = await invokeApp(devApp, {
      method: "GET",
      url: "/api/unknown-route",
      headers: { origin: "http://localhost:3000" },
    });
    assert.equal(devLocalRes.status, 404);
    assert.equal(devLocalRes.headers["access-control-allow-origin"], "http://localhost:3000");

    process.env.NODE_ENV = "production";
    process.env.CLIENT_ORIGIN = "https://app.example.com/, https://preview.example.com";
    const prodOrigins = getAllowedOrigins();
    assert.deepEqual(prodOrigins, ["https://app.example.com", "https://preview.example.com"]);

    const prodApp = createApp({ allowedOrigins: prodOrigins });

    const allowedRes = await invokeApp(prodApp, {
      method: "GET",
      url: "/api/unknown-route",
      headers: { origin: "https://app.example.com" },
    });
    assert.equal(allowedRes.status, 404);
    assert.equal(allowedRes.headers["access-control-allow-origin"], "https://app.example.com");

    const blockedRes = await invokeApp(prodApp, {
      method: "GET",
      url: "/api/unknown-route",
      headers: { origin: "https://evil.example.com" },
    });
    assert.equal(blockedRes.status, 403);
    assert.deepEqual(blockedRes.body, { message: "Not allowed by CORS" });

    const blockedLocalInProd = await invokeApp(prodApp, {
      method: "GET",
      url: "/api/unknown-route",
      headers: { origin: "http://localhost:3000" },
    });
    assert.equal(blockedLocalInProd.status, 403);
  } finally {
    if (prevOrigin === undefined) delete process.env.CLIENT_ORIGIN;
    else process.env.CLIENT_ORIGIN = prevOrigin;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }
});
