import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { fetchFinancialSummary } from "../services/SummaryService";
import { clearStoredToken, getStoredToken } from "../services/api";
import {
  formatCurrency,
  formatDisplayDate,
  formatMonthYear,
} from "../utils/validation";
import ChartCanvas from "../components/ChartCanvas";
import "./Dashboard.css";

const CATEGORY_COLORS = [
  "#2563eb",
  "#16a34a",
  "#d97706",
  "#dc2626",
  "#7c3aed",
  "#0891b2",
  "#db2777",
  "#4f46e5",
  "#64748b",
];

const getBudgetStatus = (percentUsed) => {
  if (percentUsed > 100) {
    return {
      label: "Exceeded",
      badgeClass: "dash-badge-danger",
      barClass: "dash-progress-danger",
    };
  }
  if (percentUsed >= 80) {
    return {
      label: "Approaching Limit",
      badgeClass: "dash-badge-warning",
      barClass: "dash-progress-warning",
    };
  }
  return {
    label: "On Track",
    badgeClass: "dash-badge-success",
    barClass: "dash-progress-success",
  };
};

const Dashboard = () => {
  const navigate = useNavigate();

  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  const loadSummary = useCallback(async () => {
    if (!getStoredToken()) {
      navigate("/login");
      return;
    }

    setIsLoading(true);
    setError("");
    try {
      const data = await fetchFinancialSummary();
      setSummary(data);
    } catch (err) {
      if (err && err.status === 401) {
        clearStoredToken();
        navigate("/login");
        return;
      }
      setError(err.message || "Failed to load financial summary.");
    } finally {
      setIsLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const overview = summary?.overview || {
    totalIncome: 0,
    totalExpenses: 0,
    currentBalance: 0,
    monthlyIncome: 0,
    monthlyExpenses: 0,
    monthlySavings: 0,
    month: new Date().getUTCMonth() + 1,
    year: new Date().getUTCFullYear(),
  };

  const monthlyTrends = useMemo(
    () => (Array.isArray(summary?.monthlyTrends) ? summary.monthlyTrends : []),
    [summary]
  );
  const categoryBreakdown = useMemo(
    () =>
      Array.isArray(summary?.categoryBreakdown)
        ? summary.categoryBreakdown
        : [],
    [summary]
  );
  const recentTransactions = useMemo(
    () =>
      Array.isArray(summary?.recentTransactions)
        ? summary.recentTransactions
        : [],
    [summary]
  );
  const budgets = useMemo(
    () => (Array.isArray(summary?.budgets) ? summary.budgets : []),
    [summary]
  );
  const savingsGoals = useMemo(
    () => (Array.isArray(summary?.savingsGoals) ? summary.savingsGoals : []),
    [summary]
  );

  const hasTrendData = monthlyTrends.some(
    (item) => Number(item.income) > 0 || Number(item.expenses) > 0
  );
  const hasCategoryData = categoryBreakdown.some(
    (item) => Number(item.total) > 0
  );

  const barChartData = useMemo(
    () => ({
      labels: monthlyTrends.map((m) => m.label),
      datasets: [
        {
          label: "Income",
          data: monthlyTrends.map((m) => m.income),
          backgroundColor: "#16a34a",
          borderRadius: 4,
        },
        {
          label: "Expenses",
          data: monthlyTrends.map((m) => m.expenses),
          backgroundColor: "#dc2626",
          borderRadius: 4,
        },
      ],
    }),
    [monthlyTrends]
  );

  const barChartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "top",
        },
        tooltip: {
          callbacks: {
            label: (ctx) =>
              `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}`,
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          ticks: {
            callback: (value) => formatCurrency(value),
          },
        },
      },
    }),
    []
  );

  const doughnutChartData = useMemo(
    () => ({
      labels: categoryBreakdown.map(
        (item) => `${item.category} (${item.percentage}%)`
      ),
      datasets: [
        {
          label: "Expenses",
          data: categoryBreakdown.map((item) => item.total),
          backgroundColor: categoryBreakdown.map(
            (_, idx) => CATEGORY_COLORS[idx % CATEGORY_COLORS.length]
          ),
          borderWidth: 2,
          borderColor: "#ffffff",
        },
      ],
    }),
    [categoryBreakdown]
  );

  const doughnutChartOptions = useMemo(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
        },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              const item = categoryBreakdown[ctx.dataIndex];
              if (!item) return "";
              return `${item.category}: ${formatCurrency(item.total)} (${item.percentage}%)`;
            },
          },
        },
      },
    }),
    [categoryBreakdown]
  );

  const currentPeriodLabel = formatMonthYear(overview.month, overview.year);

  if (isLoading) {
    return (
      <div className="dash-page">
        <div className="dash-loading" role="status">
          Loading financial dashboard...
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="dash-page">
        <div className="dash-error-box" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="dash-btn-primary"
            onClick={loadSummary}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="dash-page">
      <header className="dash-header">
        <div>
          <h1>Financial Dashboard</h1>
          <p className="dash-subtitle">
            Overview for {currentPeriodLabel}
          </p>
        </div>
        <div className="dash-quick-actions">
          <Link to="/income" className="dash-action-link">
            + Add Income
          </Link>
          <Link to="/expenses" className="dash-action-link dash-action-outline">
            + Add Expense
          </Link>
        </div>
      </header>

      {/* A. Overview Cards */}
      <section className="dash-cards" aria-label="Financial overview">
        <article className="dash-card">
          <span className="dash-card-label">Total Income</span>
          <strong className="dash-card-value dash-positive">
            {formatCurrency(overview.totalIncome)}
          </strong>
          <span className="dash-card-meta">All-time earnings</span>
        </article>

        <article className="dash-card">
          <span className="dash-card-label">Total Expenses</span>
          <strong className="dash-card-value dash-negative">
            {formatCurrency(overview.totalExpenses)}
          </strong>
          <span className="dash-card-meta">All-time spending</span>
        </article>

        <article className="dash-card">
          <span className="dash-card-label">Current Balance</span>
          <strong
            className={`dash-card-value ${
              overview.currentBalance >= 0 ? "dash-positive" : "dash-negative"
            }`}
          >
            {formatCurrency(overview.currentBalance)}
          </strong>
          <span className="dash-card-meta">Total income minus expenses</span>
        </article>

        <article className="dash-card">
          <span className="dash-card-label">Monthly Savings</span>
          <strong
            className={`dash-card-value ${
              overview.monthlySavings >= 0 ? "dash-positive" : "dash-negative"
            }`}
          >
            {formatCurrency(overview.monthlySavings)}
          </strong>
          <span className="dash-card-meta">
            {currentPeriodLabel}: {formatCurrency(overview.monthlyIncome)} in /{" "}
            {formatCurrency(overview.monthlyExpenses)} out
          </span>
        </article>
      </section>

      {/* B. Financial Charts */}
      <section className="dash-charts-grid" aria-label="Financial charts">
        <div className="dash-panel">
          <div className="dash-panel-header">
            <h2>6-Month Income vs Expenses</h2>
          </div>
          {hasTrendData ? (
            <ChartCanvas
              type="bar"
              data={barChartData}
              options={barChartOptions}
              ariaLabel="Six-month income versus expenses bar chart"
              height={300}
            />
          ) : (
            <p className="dash-empty">
              No income or expense activity recorded in the last 6 months.
            </p>
          )}
        </div>

        <div className="dash-panel">
          <div className="dash-panel-header">
            <h2>Expense Distribution ({currentPeriodLabel})</h2>
          </div>
          {hasCategoryData ? (
            <ChartCanvas
              type="doughnut"
              data={doughnutChartData}
              options={doughnutChartOptions}
              ariaLabel="Current-month expense distribution by category doughnut chart"
              height={300}
            />
          ) : (
            <p className="dash-empty">
              No expenses recorded for {currentPeriodLabel} yet.
            </p>
          )}
        </div>
      </section>

      {/* C. Recent Transactions */}
      <section className="dash-panel" aria-label="Recent transactions">
        <div className="dash-panel-header">
          <h2>Recent Transactions</h2>
          <Link to="/transactions" className="dash-panel-link">
            View All Transactions
          </Link>
        </div>

        {recentTransactions.length === 0 ? (
          <p className="dash-empty">
            No transactions yet. Add an income or expense record to get started.
          </p>
        ) : (
          <div className="dash-table-wrap">
            <table className="dash-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Category / Source</th>
                  <th>Date</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {recentTransactions.map((tx) => {
                  const isIncome = tx.type === "income";
                  return (
                    <tr key={`${tx.type}-${tx._id}`}>
                      <td className="dash-tx-title">{tx.title}</td>
                      <td>
                        <span
                          className={`dash-badge ${
                            isIncome ? "dash-badge-success" : "dash-badge-danger"
                          }`}
                        >
                          {isIncome ? "Income" : "Expense"}
                        </span>
                      </td>
                      <td>
                        <span className="dash-badge dash-badge-neutral">
                          {tx.categoryOrSource || "Other"}
                        </span>
                      </td>
                      <td>{formatDisplayDate(tx.date)}</td>
                      <td
                        className={
                          isIncome ? "dash-amount-income" : "dash-amount-expense"
                        }
                      >
                        {isIncome ? "+" : "-"}
                        {formatCurrency(tx.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* D & E. Budget Overview and Savings Goals */}
      <section className="dash-bottom-grid">
        <div className="dash-panel" aria-label="Budget overview">
          <div className="dash-panel-header">
            <h2>Budget Overview ({currentPeriodLabel})</h2>
            <Link to="/budgets" className="dash-panel-link">
              Manage Budgets
            </Link>
          </div>

          {budgets.length === 0 ? (
            <p className="dash-empty">
              No budgets configured for {currentPeriodLabel}.
            </p>
          ) : (
            <div className="dash-list">
              {budgets.map((budget) => {
                const status = getBudgetStatus(budget.percentUsed);
                const clampedWidth = Math.min(
                  100,
                  Math.max(0, Number(budget.percentUsed) || 0)
                );

                return (
                  <div key={budget._id} className="dash-item-card">
                    <div className="dash-item-top">
                      <strong>{budget.category}</strong>
                      <span className={`dash-badge ${status.badgeClass}`}>
                        {status.label} ({budget.percentUsed}%)
                      </span>
                    </div>

                    <div
                      className="dash-progress-track"
                      role="progressbar"
                      aria-valuenow={Math.round(clampedWidth)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${budget.category} budget progress`}
                    >
                      <div
                        className={`dash-progress-fill ${status.barClass}`}
                        style={{ width: `${clampedWidth}%` }}
                      />
                    </div>

                    <div className="dash-item-meta">
                      <span>Limit: {formatCurrency(budget.amount)}</span>
                      <span>Spent: {formatCurrency(budget.spent)}</span>
                      <span>
                        {budget.remaining < 0
                          ? `Over by: ${formatCurrency(Math.abs(budget.remaining))}`
                          : `Remaining: ${formatCurrency(budget.remaining)}`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="dash-panel" aria-label="Savings goals overview">
          <div className="dash-panel-header">
            <h2>Savings Goals</h2>
            <Link to="/savings" className="dash-panel-link">
              Manage Savings Goals
            </Link>
          </div>

          {savingsGoals.length === 0 ? (
            <p className="dash-empty">
              No savings goals created yet.
            </p>
          ) : (
            <div className="dash-list">
              {savingsGoals.map((goal) => {
                const clampedWidth = Math.min(
                  100,
                  Math.max(0, Number(goal.progressPercent) || 0)
                );

                return (
                  <div key={goal._id} className="dash-item-card">
                    <div className="dash-item-top">
                      <strong>{goal.title}</strong>
                      <span
                        className={`dash-badge ${
                          goal.progressPercent >= 100
                            ? "dash-badge-success"
                            : "dash-badge-neutral"
                        }`}
                      >
                        {goal.progressPercent}%
                      </span>
                    </div>

                    <div
                      className="dash-progress-track"
                      role="progressbar"
                      aria-valuenow={Math.round(clampedWidth)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${goal.title} savings progress`}
                    >
                      <div
                        className="dash-progress-fill dash-progress-success"
                        style={{ width: `${clampedWidth}%` }}
                      />
                    </div>

                    <div className="dash-item-meta">
                      <span>Target: {formatCurrency(goal.targetAmount)}</span>
                      <span>Saved: {formatCurrency(goal.currentAmount)}</span>
                      <span>
                        {goal.remainingAmount > 0
                          ? `Remaining: ${formatCurrency(goal.remainingAmount)}`
                          : "Goal Reached"}
                      </span>
                    </div>

                    {goal.targetDate && (
                      <div className="dash-item-date">
                        Target Date: {formatDisplayDate(goal.targetDate)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default Dashboard;
