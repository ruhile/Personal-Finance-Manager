# Personal Finance Manager

A full-stack MERN (MongoDB, Express.js, React, Node.js) personal finance application for tracking income and expenses, managing monthly category budgets, monitoring independent savings goals, and visualizing financial trends.

---

## Features

- **User Authentication & Route Protection**
  - User registration and login with `bcryptjs` password hashing and `jsonwebtoken` (JWT) authentication.
  - Protected frontend routes (`Dashboard`, `Transactions`, `Expenses`, `Income`, `Budgets`, `Savings Goals`), client-side expired-JWT cleanup, and logout.
  - Strict user-level ownership on every financial record and API query (`req.userId`).
- **Expense & Income Management**
  - Create, view, edit, and delete expenses (`title`, `amount`, `category`, `date`, `notes`) and income (`title`, `amount`, `source`, `date`, `notes`).
  - Category/source and UTC date-range filtering, newest-first sorting, delete confirmations, and backward-compatible `"Other"` handling for legacy expenses without a category.
- **Monthly Budgets**
  - Set monthly category spending limits (`month`, `year`) with a unique compound index preventing duplicate budgets per user/category/month/year (`409 Conflict`).
  - Dynamic spending aggregation from actual `Expense` records using UTC month boundaries, with `>= 80%` approaching-limit warnings and `> 100%` exceeded-budget states.
- **Savings Goals**
  - Create, edit, update saved progress, and delete savings goals (`targetAmount`, `currentAmount`, optional `targetDate`, `notes`).
  - Automatically calculates `remainingAmount` and `progressPercent` while keeping savings goal balances independent from income and expense totals.
- **Financial Summary & Interactive Charts**
  - Overview cards for **Total Income**, **Total Expenses**, **Current Balance** (all-time income minus expenses), and **Monthly Savings** (current-month income minus expenses), formatted in INR (`₹`).
  - **Chart.js** 6-month Income vs Expenses bar chart and current-month Expense Distribution doughnut chart with empty, loading, and error states.
- **Security Hardening**
  - Startup environment validation (`MONGO_URI`, `JWT_SECRET` with no fallback secret), DB-before-listen startup ordering, `helmet` security headers, `CLIENT_ORIGIN`-restricted CORS, `express-rate-limit` on `/api/auth/register` and `/api/auth/login`, input validation, and centralized JSON error handling.

---

## Technology Stack

- **Frontend:** React 19, React Router 7, Chart.js 4, Native Fetch API, CSS
- **Backend:** Node.js, Express.js 4, Helmet, CORS, `express-rate-limit`, `bcryptjs`, `jsonwebtoken`, `dotenv`
- **Database:** MongoDB, Mongoose 8

---

## Architecture & Folder Structure

```text
Financial/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── config/
│   │   └── env.js                 # Startup env validation & CORS origin parser
│   ├── integration/
│   │   └── mongodb.integration.test.js
│   ├── middleware/
│   │   ├── auth.js                # JWT Bearer verification middleware
│   │   ├── errorHandler.js        # 404 & centralized JSON error handling
│   │   └── rateLimiter.js         # Auth endpoint rate limiting
│   ├── models/
│   │   ├── Budget.js              # Monthly category budget + unique index
│   │   ├── Expense.js             # Expense schema (userId, category, date, notes)
│   │   ├── Income.js              # Income schema (userId, source, date, notes)
│   │   ├── Savings.js             # Independent savings goal schema
│   │   └── User.js                # User account schema
│   ├── routes/
│   │   ├── auth.js                # /api/auth (register, login)
│   │   ├── budgets.js             # /api/budgets CRUD
│   │   ├── expense.js             # /api/expenses CRUD
│   │   ├── income.js              # /api/income CRUD
│   │   ├── savings.js             # /api/savings CRUD
│   │   └── summary.js             # /api/summary aggregation endpoint
│   ├── tests/                     # Unit & in-memory integration test suites
│   ├── utils/
│   │   ├── financeCalculations.js # UTC month bounds, budget/summary aggregations
│   │   ├── queryFilters.js        # Date-range query builder
│   │   └── validation.js          # Shared backend input validators
│   ├── package.json
│   └── server.js
└── frontend/
    ├── .env.example
    ├── public/
    ├── vercel.json                # SPA rewrite rules for React Router routes
    └── src/
        ├── components/
        │   ├── ChartCanvas.js         # Reusable Chart.js useRef/useEffect wrapper
        │   ├── Navbar.js
        │   ├── ProtectedRoute.js
        │   ├── TransactionFilters.js
        │   ├── TransactionForm.js
        │   ├── TransactionList.js
        │   └── TransactionManager.js
        ├── pages/
        │   ├── Budgets.js
        │   ├── Dashboard.js
        │   ├── Expenses.js
        │   ├── Home.js
        │   ├── Income.js
        │   ├── Login.js
        │   ├── Register.js
        │   ├── Savings.js
        │   └── Transactions.js
        ├── services/
        │   ├── api.js                 # Centralized REACT_APP_API_URL & token helpers
        │   ├── AuthService.js
        │   ├── BudgetService.js
        │   ├── ExpenseService.js
        │   ├── IncomeService.js
        │   ├── SavingsService.js
        │   └── SummaryService.js
        ├── utils/
        │   └── validation.js
        ├── App.js
        └── index.js
```

---

## Installation

```bash
# Install backend dependencies
npm --prefix backend install

# Install frontend dependencies
npm --prefix frontend install
```

---

## Environment Variables

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` (never commit `.env` files to version control):

```env
MONGO_URI=mongodb+srv://<username>:<password>@<cluster-host>/<database>?retryWrites=true&w=majority
JWT_SECRET=<your-long-random-secret>
CLIENT_ORIGIN=http://localhost:3000
PORT=5000
```

- `MONGO_URI` *(required)*: MongoDB connection string. Backend exits on startup if missing or unreachable.
- `JWT_SECRET` *(required)*: Secret key used to sign and verify JWTs. Backend exits on startup if missing.
- `CLIENT_ORIGIN` *(required for browser cross-origin access)*: Allowed frontend origin(s), comma-separated without trailing slashes (e.g. `https://your-app.vercel.app` in production, or `http://localhost:3000,https://your-app.vercel.app`). In non-production (`NODE_ENV !== "production"`), `http://localhost:3000` is automatically allowed; in production (`NODE_ENV=production`), only origins listed in `CLIENT_ORIGIN` are permitted.
- `PORT` *(optional)*: Backend HTTP port (defaults to `5000`; hosting providers like Render inject `PORT` automatically).

### Frontend (`frontend/.env.development.local`)

Copy `frontend/.env.example` to `frontend/.env.development.local` for local development (git-ignored):

```env
REACT_APP_API_URL=http://localhost:5000
```

- **Local Development:** `frontend/.env.development.local` points Create React App's dev server at `http://localhost:5000` (and non-production code also falls back to `http://localhost:5000`).
- **Production Builds:** Create React App embeds `REACT_APP_*` variables at build time. `npm --prefix frontend run build` validates that `REACT_APP_API_URL` is configured (and rejects `localhost` on Vercel) so a production bundle never silently calls `http://localhost:5000`.

---

## Running Locally

Start the backend and frontend in separate terminals:

```bash
# Terminal 1: Start Express API (connects to MongoDB before listening)
npm --prefix backend start

# Terminal 2: Start React dev server (http://localhost:3000)
npm --prefix frontend start
```

---

## API Endpoints

All routes except `/api/auth/register` and `/api/auth/login` require `Authorization: Bearer <token>`.

### Authentication
- `POST /api/auth/register` — Register a user (`{ name, email, password }`). Password requires min 6 chars with at least one letter and one number. Rate-limited.
- `POST /api/auth/login` — Authenticate user (`{ email, password }`) and return `{ token }`. Rate-limited.

### Expenses (`/api/expenses`)
- `GET /api/expenses` — List user expenses sorted newest-first. Supports `?category=<category>&startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`.
- `POST /api/expenses` — Create expense (`{ title, amount, category?, date?, notes? }`). Legacy/omitted `category` defaults to `"Other"`.
- `PUT /api/expenses/:id` — Update owned expense.
- `DELETE /api/expenses/:id` — Delete owned expense.

### Income (`/api/income`)
- `GET /api/income` — List user income records sorted newest-first. Supports `?source=<source>&startDate=YYYY-MM-DD&endDate=YYYY-MM-DD`.
- `POST /api/income` — Create income (`{ title, amount, source?, date?, notes? }`).
- `PUT /api/income/:id` — Update owned income record.
- `DELETE /api/income/:id` — Delete owned income record.

### Budgets (`/api/budgets`)
- `GET /api/budgets` — List user budgets with computed `spent`, `remaining`, and `percentUsed` from actual expenses. Supports `?month=1..12&year=2000..2100`.
- `POST /api/budgets` — Create budget (`{ category, amount, month, year }`). Returns `409` on duplicate `(userId, category, month, year)`.
- `PUT /api/budgets/:id` — Update owned budget (returns `409` on duplicate collision).
- `DELETE /api/budgets/:id` — Delete owned budget.

### Savings Goals (`/api/savings`)
- `GET /api/savings` — List user savings goals with computed `remainingAmount` and `progressPercent`.
- `POST /api/savings` — Create goal (`{ title, targetAmount, currentAmount?, targetDate?, notes? }`).
- `PUT /api/savings/:id` — Update owned goal (including `currentAmount` progress).
- `DELETE /api/savings/:id` — Delete owned goal.

### Financial Summary (`/api/summary`)
- `GET /api/summary` — Returns:
  - `overview`: `{ totalIncome, totalExpenses, currentBalance, monthlyIncome, monthlyExpenses, monthlySavings, month, year }`
  - `monthlyTrends`: 6 chronological months (current + previous 5 UTC months) with `{ month, year, label, income, expenses }`
  - `categoryBreakdown`: Current-month expense totals and percentages per category
  - `recentTransactions`: Latest 10 combined income and expense entries sorted newest-first
  - `budgets`: Current-month budgets with `spent`, `remaining`, and `percentUsed`
  - `savingsGoals`: User savings goals with `remainingAmount` and `progressPercent`

---

## Testing

```bash
# Backend unit & in-memory integration tests
npm --prefix backend test

# Backend real MongoDB integration test (use a dedicated test DB URI, never production!)
TEST_MONGO_URI=mongodb://127.0.0.1:27017/finance_manager_test npm --prefix backend run test:integration

# Frontend Jest tests
npm --prefix frontend test -- --watchAll=false

# Frontend production build (requires REACT_APP_API_URL to avoid localhost fallback)
REACT_APP_API_URL=https://your-backend-service.onrender.com npm --prefix frontend run build
```

---

## Screenshots

> Add portfolio screenshots after capturing your deployed or local environment:

- **Dashboard Overview & Charts:** `![Dashboard Screenshot](./docs/screenshots/dashboard.png)`
- **Transactions (Income & Expenses):** `![Transactions Screenshot](./docs/screenshots/transactions.png)`
- **Monthly Budgets:** `![Budgets Screenshot](./docs/screenshots/budgets.png)`
- **Savings Goals:** `![Savings Goals Screenshot](./docs/screenshots/savings.png)`

---

## Deployment & Production Setup

### 1. Connecting MongoDB Atlas
1. Create a cluster in **MongoDB Atlas** and open **Database Access** to create a database user with read/write permissions.
2. If your database password contains special characters (`@`, `:`, `/`, `?`, `#`, `%`, `&`), URL-encode them (for example `@` -> `%40`) inside `MONGO_URI`.
3. Open **Network Access** and allow connections from your backend host (e.g., Render outbound IPs or `0.0.0.0/0` if dynamic IPs are used by your free-tier host).
4. Copy the driver connection string (`mongodb+srv://<username>:<password>@<cluster-host>/<database>?retryWrites=true&w=majority`) into `MONGO_URI`.

### 2. Deploying Backend (Render)
- **Root Directory:** `backend`
- **Build Command:** `npm install`
- **Start Command:** `npm start` (`node server.js`)
- **Environment Variables:**
  - `MONGO_URI`: Your MongoDB Atlas connection string.
  - `JWT_SECRET`: A strong random production secret.
  - `CLIENT_ORIGIN`: Your exact Vercel frontend URL with no trailing slash (e.g., `https://your-app.vercel.app`). Separate multiple origins with commas.
  - `NODE_ENV`: `production`
  - `PORT`: Provided automatically by Render (or set manually if needed).

### 3. Deploying Frontend (Vercel)
- **Root Directory:** `frontend`
- **Build Command:** `npm run build`
- **Output Directory:** `build`
- **SPA Routing:** `frontend/vercel.json` rewrites client routes (`/dashboard`, `/transactions`, `/budgets`, `/savings`, etc.) to `/index.html` so direct loads and browser refreshes do not return 404.
- **Environment Variables:**
  - `REACT_APP_API_URL`: Your deployed Render backend base URL with no trailing slash (e.g., `https://your-backend-service.onrender.com`).
- **Important:** Create React App bakes `REACT_APP_API_URL` into static JS assets during the build. Whenever you add or change `REACT_APP_API_URL` in Vercel, trigger a **Redeploy** with **Use existing Build Cache** unchecked so the new bundle uses the updated API URL.

---

## Database Compatibility & Legacy Migration Plan

- **Legacy expenses without `category`:** Automatically normalized to `"Other"` at read and aggregation time (`/api/expenses`, `/api/budgets`, `/api/summary`). No destructive migration is needed.
- **Legacy expenses without `userId`:** Expenses created before user ownership was introduced remain preserved in MongoDB, but are **not** visible through user-scoped queries (`{ userId: req.userId }`).
- **Safe manual migration plan (only after taking a database backup):**
  1. Inspect orphaned records: `db.expenses.find({ userId: { $exists: false } })`.
  2. Assign orphaned records to the target user's `ObjectId`:
     ```js
     db.expenses.updateMany(
       { userId: { $exists: false } },
       { $set: { userId: ObjectId("<target-user-id>") } }
     );
     ```
  3. Optionally backfill missing categories:
     ```js
     db.expenses.updateMany(
       { $or: [{ category: { $exists: false } }, { category: null }, { category: "" }] },
       { $set: { category: "Other" } }
     );
     ```
