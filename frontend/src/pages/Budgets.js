import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchBudgets,
  addBudget,
  updateBudget,
  deleteBudget,
} from "../services/BudgetService";
import { clearStoredToken, getStoredToken } from "../services/api";
import {
  EXPENSE_CATEGORIES,
  MONTH_NAMES,
  formatCurrency,
  formatMonthYear,
  validateExpenseCategory,
  validateMonth,
  validatePositiveAmount,
  validateYear,
} from "../utils/validation";
import "./Transactions.css";
import "./Planning.css";

const Budgets = () => {
  const now = new Date();
  const currentMonth = now.getMonth() + 1;
  const currentYear = now.getFullYear();

  const navigate = useNavigate();

  const [budgets, setBudgets] = useState([]);
  const [filterMonth, setFilterMonth] = useState(String(currentMonth));
  const [filterYear, setFilterYear] = useState(String(currentYear));

  const [category, setCategory] = useState("Food");
  const [amount, setAmount] = useState("");
  const [month, setMonth] = useState(String(currentMonth));
  const [year, setYear] = useState(String(currentYear));
  const [editingBudget, setEditingBudget] = useState(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleAuthError = useCallback(
    (err) => {
      if (err && err.status === 401) {
        clearStoredToken();
        navigate("/login");
        return true;
      }
      return false;
    },
    [navigate]
  );

  const loadBudgets = useCallback(async () => {
    if (!getStoredToken()) {
      navigate("/login");
      return;
    }

    setIsLoading(true);
    setError("");
    try {
      const filters = {};
      if (filterMonth !== "All") filters.month = filterMonth;
      if (filterYear !== "") filters.year = filterYear;

      const data = await fetchBudgets(filters);
      setBudgets(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || "Failed to load budgets.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [filterMonth, filterYear, handleAuthError, navigate]);

  useEffect(() => {
    loadBudgets();
  }, [loadBudgets]);

  const resetForm = () => {
    setEditingBudget(null);
    setCategory("Food");
    setAmount("");
    setMonth(filterMonth === "All" ? String(currentMonth) : filterMonth);
    setYear(filterYear || String(currentYear));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const categoryCheck = validateExpenseCategory(category, { required: true });
    if (!categoryCheck.valid) {
      setError(categoryCheck.message);
      return;
    }

    const amountCheck = validatePositiveAmount(amount, "Budget amount");
    if (!amountCheck.valid) {
      setError(amountCheck.message);
      return;
    }

    const monthCheck = validateMonth(month);
    if (!monthCheck.valid) {
      setError(monthCheck.message);
      return;
    }

    const yearCheck = validateYear(year);
    if (!yearCheck.valid) {
      setError(yearCheck.message);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        category: categoryCheck.value,
        amount: amountCheck.value,
        month: monthCheck.value,
        year: yearCheck.value,
      };
      if (editingBudget) {
        await updateBudget(editingBudget._id, payload);
        setSuccess("Budget updated successfully.");
      } else {
        await addBudget(payload);
        setSuccess("Budget created successfully.");
      }
      resetForm();
      await loadBudgets();
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || "Failed to save budget.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (budget) => {
    setError("");
    setSuccess("");
    setEditingBudget(budget);
    setCategory(budget.category);
    setAmount(String(budget.amount));
    setMonth(String(budget.month));
    setYear(String(budget.year));
  };

  const handleDelete = async (budget) => {
    if (
      !window.confirm(
        `Delete ${budget.category} budget for ${formatMonthYear(
          budget.month,
          budget.year
        )}?`
      )
    ) {
      return;
    }

    setError("");
    setSuccess("");
    setDeletingId(budget._id);
    try {
      await deleteBudget(budget._id);
      if (editingBudget && editingBudget._id === budget._id) {
        resetForm();
      }
      setSuccess("Budget deleted successfully.");
      await loadBudgets();
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || "Failed to delete budget.");
      }
    } finally {
      setDeletingId(null);
    }
  };

  const getBudgetStatus = (percentUsed) => {
    if (percentUsed > 100) {
      return {
        label: "Exceeded",
        cardClass: "plan-card-exceeded",
        badgeClass: "plan-status-exceeded",
        barClass: "plan-progress-exceeded",
      };
    }
    if (percentUsed >= 80) {
      return {
        label: "Approaching Limit",
        cardClass: "plan-card-warning",
        badgeClass: "plan-status-warning",
        barClass: "plan-progress-warning",
      };
    }
    return {
      label: "On Track",
      cardClass: "",
      badgeClass: "plan-status-ok",
      barClass: "plan-progress-ok",
    };
  };

  return (
    <div className="tx-page">
      <div className="tx-header">
        <h2>Monthly Budgets</h2>
        <div className="tx-summary-pill">Active Budgets: {budgets.length}</div>
      </div>

      {error && (
        <p className="tx-alert tx-alert-error" role="alert">
          {error}
        </p>
      )}
      {success && (
        <p className="tx-alert tx-alert-success" role="status">
          {success}
        </p>
      )}

      <section className="tx-section">
        <h3>{editingBudget ? "Edit Budget" : "Create Monthly Budget"}</h3>
        <form onSubmit={handleSubmit} className="tx-form" noValidate>
          <div className="tx-form-grid">
            <div className="tx-field">
              <label htmlFor="budget-category">Category</label>
              <select
                id="budget-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="tx-field">
              <label htmlFor="budget-amount">Monthly Limit (₹)</label>
              <input
                id="budget-amount"
                type="number"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                min="0.01"
                step="any"
                required
              />
            </div>

            <div className="tx-field">
              <label htmlFor="budget-month">Month</label>
              <select
                id="budget-month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
              >
                {MONTH_NAMES.map((name, idx) => (
                  <option key={name} value={String(idx + 1)}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="tx-field">
              <label htmlFor="budget-year">Year</label>
              <input
                id="budget-year"
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                min="2000"
                max="2100"
                required
              />
            </div>
          </div>

          <div className="tx-form-actions">
            <button
              type="submit"
              className="tx-btn tx-btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Saving..."
                : editingBudget
                ? "Update Budget"
                : "Set Budget"}
            </button>
            {editingBudget && (
              <button
                type="button"
                className="tx-btn tx-btn-secondary"
                onClick={resetForm}
                disabled={isSubmitting}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="tx-section">
        <h3>Filter by Period</h3>
        <div className="tx-filters">
          <div className="tx-field">
            <label htmlFor="filter-budget-month">Month</label>
            <select
              id="filter-budget-month"
              value={filterMonth}
              onChange={(e) => setFilterMonth(e.target.value)}
            >
              <option value="All">All Months</option>
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={String(idx + 1)}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          <div className="tx-field">
            <label htmlFor="filter-budget-year">Year</label>
            <input
              id="filter-budget-year"
              type="number"
              value={filterYear}
              onChange={(e) => setFilterYear(e.target.value)}
              min="2000"
              max="2100"
              placeholder="All years"
            />
          </div>

          <div className="tx-filter-reset">
            <button
              type="button"
              className="tx-btn tx-btn-secondary"
              onClick={() => {
                setFilterMonth(String(currentMonth));
                setFilterYear(String(currentYear));
              }}
            >
              Current Month
            </button>
          </div>
        </div>
      </section>

      {isLoading ? (
        <p className="tx-state-message">Loading budgets...</p>
      ) : budgets.length === 0 ? (
        <p className="tx-state-message">
          No budgets set for this period. Create a category budget above to track spending.
        </p>
      ) : (
        <div className="plan-grid">
          {budgets.map((budget) => {
            const status = getBudgetStatus(budget.percentUsed);
            const clampedWidth = Math.min(100, Math.max(0, budget.percentUsed));

            return (
              <article
                key={budget._id}
                className={`plan-card ${status.cardClass}`}
              >
                <div className="plan-card-header">
                  <div>
                    <h4 className="plan-card-title">{budget.category}</h4>
                    <span className="plan-card-subtitle">
                      {formatMonthYear(budget.month, budget.year)}
                    </span>
                  </div>
                  <span className={`plan-status-badge ${status.badgeClass}`}>
                    {status.label}
                  </span>
                </div>

                <div className="plan-metrics">
                  <div>
                    <span className="plan-metric-label">Budget Limit</span>
                    <span className="plan-metric-value">
                      {formatCurrency(budget.amount)}
                    </span>
                  </div>
                  <div>
                    <span className="plan-metric-label">Spent</span>
                    <span className="plan-metric-value">
                      {formatCurrency(budget.spent)}
                    </span>
                  </div>
                  <div>
                    <span className="plan-metric-label">
                      {budget.remaining < 0 ? "Over Budget" : "Remaining"}
                    </span>
                    <span className="plan-metric-value">
                      {formatCurrency(Math.abs(budget.remaining))}
                    </span>
                  </div>
                  <div>
                    <span className="plan-metric-label">Usage</span>
                    <span className="plan-metric-value">
                      {budget.percentUsed}%
                    </span>
                  </div>
                </div>

                <div
                  className="plan-progress-track"
                  role="progressbar"
                  aria-valuenow={Math.round(clampedWidth)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${budget.category} budget usage`}
                >
                  <div
                    className={`plan-progress-fill ${status.barClass}`}
                    style={{ width: `${clampedWidth}%` }}
                  />
                </div>

                <div className="tx-row-actions">
                  <button
                    type="button"
                    className="tx-btn-sm tx-btn-edit"
                    onClick={() => handleEdit(budget)}
                    disabled={deletingId === budget._id}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="tx-btn-sm tx-btn-delete"
                    onClick={() => handleDelete(budget)}
                    disabled={deletingId === budget._id}
                  >
                    {deletingId === budget._id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Budgets;
