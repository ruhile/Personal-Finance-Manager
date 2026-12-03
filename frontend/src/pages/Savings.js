import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchSavings,
  addSavingsGoal,
  updateSavingsGoal,
  deleteSavingsGoal,
} from "../services/SavingsService";
import { clearStoredToken, getStoredToken } from "../services/api";
import {
  formatCurrency,
  formatDisplayDate,
  toDateInputValue,
  validateDate,
  validateNonNegativeAmount,
  validateNotes,
  validatePositiveAmount,
  validateTitle,
} from "../utils/validation";
import "./Transactions.css";
import "./Planning.css";

const Savings = () => {
  const navigate = useNavigate();

  const [goals, setGoals] = useState([]);
  const [title, setTitle] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [currentAmount, setCurrentAmount] = useState("0");
  const [targetDate, setTargetDate] = useState("");
  const [notes, setNotes] = useState("");
  const [editingGoal, setEditingGoal] = useState(null);
  const [quickAmounts, setQuickAmounts] = useState({});

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [updatingGoalId, setUpdatingGoalId] = useState(null);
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

  const loadGoals = useCallback(async () => {
    if (!getStoredToken()) {
      navigate("/login");
      return;
    }

    setIsLoading(true);
    setError("");
    try {
      const data = await fetchSavings();
      const list = Array.isArray(data) ? data : [];
      setGoals(list);
      const nextQuick = {};
      list.forEach((g) => {
        nextQuick[g._id] = String(g.currentAmount ?? 0);
      });
      setQuickAmounts(nextQuick);
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || "Failed to load savings goals.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [handleAuthError, navigate]);

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  const resetForm = () => {
    setEditingGoal(null);
    setTitle("");
    setTargetAmount("");
    setCurrentAmount("0");
    setTargetDate("");
    setNotes("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const titleCheck = validateTitle(title, "Savings goal title");
    if (!titleCheck.valid) {
      setError(titleCheck.message);
      return;
    }

    const targetCheck = validatePositiveAmount(targetAmount, "Target amount");
    if (!targetCheck.valid) {
      setError(targetCheck.message);
      return;
    }

    const currentCheck = validateNonNegativeAmount(
      currentAmount === "" ? "0" : currentAmount,
      "Current saved amount"
    );
    if (!currentCheck.valid) {
      setError(currentCheck.message);
      return;
    }

    const dateCheck = validateDate(targetDate, {
      required: false,
      fieldName: "Target date",
    });
    if (!dateCheck.valid) {
      setError(dateCheck.message);
      return;
    }

    const notesCheck = validateNotes(notes);
    if (!notesCheck.valid) {
      setError(notesCheck.message);
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        title: titleCheck.value,
        targetAmount: targetCheck.value,
        currentAmount: currentCheck.value,
        targetDate: dateCheck.value || "",
        notes: notesCheck.value,
      };
      if (editingGoal) {
        await updateSavingsGoal(editingGoal._id, payload);
        setSuccess("Savings goal updated successfully.");
      } else {
        await addSavingsGoal(payload);
        setSuccess("Savings goal created successfully.");
      }
      resetForm();
      await loadGoals();
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || "Failed to save savings goal.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickProgressUpdate = async (goalId) => {
    setError("");
    setSuccess("");
    const check = validateNonNegativeAmount(
      quickAmounts[goalId],
      "Current saved amount"
    );
    if (!check.valid) {
      setError(check.message);
      return;
    }

    setUpdatingGoalId(goalId);
    try {
      await updateSavingsGoal(goalId, { currentAmount: check.value });
      setSuccess("Savings progress updated.");
      await loadGoals();
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || "Failed to update savings progress.");
      }
    } finally {
      setUpdatingGoalId(null);
    }
  };

  const handleEdit = (goal) => {
    setError("");
    setSuccess("");
    setEditingGoal(goal);
    setTitle(goal.title);
    setTargetAmount(String(goal.targetAmount));
    setCurrentAmount(String(goal.currentAmount));
    setTargetDate(goal.targetDate ? toDateInputValue(goal.targetDate) : "");
    setNotes(goal.notes || "");
  };

  const handleDelete = async (goal) => {
    if (!window.confirm(`Delete savings goal "${goal.title}"?`)) {
      return;
    }

    setError("");
    setSuccess("");
    setDeletingId(goal._id);
    try {
      await deleteSavingsGoal(goal._id);
      if (editingGoal && editingGoal._id === goal._id) {
        resetForm();
      }
      setSuccess(`Deleted savings goal "${goal.title}".`);
      await loadGoals();
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || "Failed to delete savings goal.");
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="tx-page">
      <div className="tx-header">
        <h2>Savings Goals</h2>
        <div className="tx-summary-pill">Total Goals: {goals.length}</div>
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
        <h3>{editingGoal ? "Edit Savings Goal" : "Create Savings Goal"}</h3>
        <form onSubmit={handleSubmit} className="tx-form" noValidate>
          <div className="tx-form-grid">
            <div className="tx-field">
              <label htmlFor="savings-title">Goal Title</label>
              <input
                id="savings-title"
                type="text"
                placeholder="e.g., Emergency Fund"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                required
              />
            </div>

            <div className="tx-field">
              <label htmlFor="savings-target">Target Amount (₹)</label>
              <input
                id="savings-target"
                type="number"
                placeholder="0.00"
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                min="0.01"
                step="any"
                required
              />
            </div>

            <div className="tx-field">
              <label htmlFor="savings-current">Current Saved (₹)</label>
              <input
                id="savings-current"
                type="number"
                placeholder="0.00"
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
                min="0"
                step="any"
                required
              />
            </div>

            <div className="tx-field">
              <label htmlFor="savings-date">Target Date (optional)</label>
              <input
                id="savings-date"
                type="date"
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>
          </div>

          <div className="tx-field">
            <label htmlFor="savings-notes">Notes (optional)</label>
            <input
              id="savings-notes"
              type="text"
              placeholder="Optional notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={500}
            />
          </div>

          <div className="tx-form-actions">
            <button
              type="submit"
              className="tx-btn tx-btn-primary"
              disabled={isSubmitting}
            >
              {isSubmitting
                ? "Saving..."
                : editingGoal
                ? "Update Goal"
                : "Create Goal"}
            </button>
            {editingGoal && (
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

      {isLoading ? (
        <p className="tx-state-message">Loading savings goals...</p>
      ) : goals.length === 0 ? (
        <p className="tx-state-message">
          No savings goals yet. Create your first savings goal above to track progress.
        </p>
      ) : (
        <div className="plan-grid">
          {goals.map((goal) => {
            const clampedWidth = Math.min(100, Math.max(0, goal.progressPercent));
            const isCompleted = goal.progressPercent >= 100;

            return (
              <article key={goal._id} className="plan-card">
                <div className="plan-card-header">
                  <div>
                    <h4 className="plan-card-title">{goal.title}</h4>
                    <span className="plan-card-subtitle">
                      {goal.targetDate
                        ? `Target: ${formatDisplayDate(goal.targetDate)}`
                        : "No target date"}
                    </span>
                  </div>
                  <span
                    className={`plan-status-badge ${
                      isCompleted ? "plan-status-ok" : "plan-status-warning"
                    }`}
                  >
                    {goal.progressPercent}%
                  </span>
                </div>

                {goal.notes && (
                  <div className="tx-notes-cell">{goal.notes}</div>
                )}

                <div className="plan-metrics">
                  <div>
                    <span className="plan-metric-label">Target Amount</span>
                    <span className="plan-metric-value">
                      {formatCurrency(goal.targetAmount)}
                    </span>
                  </div>
                  <div>
                    <span className="plan-metric-label">Saved</span>
                    <span className="plan-metric-value">
                      {formatCurrency(goal.currentAmount)}
                    </span>
                  </div>
                  <div>
                    <span className="plan-metric-label">Remaining</span>
                    <span className="plan-metric-value">
                      {goal.remainingAmount > 0
                        ? formatCurrency(goal.remainingAmount)
                        : "Goal Reached"}
                    </span>
                  </div>
                  <div>
                    <span className="plan-metric-label">Progress</span>
                    <span className="plan-metric-value">
                      {goal.progressPercent}%
                    </span>
                  </div>
                </div>

                <div
                  className="plan-progress-track"
                  role="progressbar"
                  aria-valuenow={Math.round(clampedWidth)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${goal.title} savings progress`}
                >
                  <div
                    className="plan-progress-fill plan-progress-ok"
                    style={{ width: `${clampedWidth}%` }}
                  />
                </div>

                <div className="plan-quick-update">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    aria-label={`Update saved amount for ${goal.title}`}
                    value={quickAmounts[goal._id] ?? String(goal.currentAmount)}
                    onChange={(e) =>
                      setQuickAmounts((prev) => ({
                        ...prev,
                        [goal._id]: e.target.value,
                      }))
                    }
                  />
                  <button
                    type="button"
                    className="tx-btn-sm tx-btn-edit"
                    onClick={() => handleQuickProgressUpdate(goal._id)}
                    disabled={updatingGoalId === goal._id}
                  >
                    {updatingGoalId === goal._id ? "Saving..." : "Save Progress"}
                  </button>
                </div>

                <div className="tx-row-actions">
                  <button
                    type="button"
                    className="tx-btn-sm tx-btn-edit"
                    onClick={() => handleEdit(goal)}
                    disabled={deletingId === goal._id}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="tx-btn-sm tx-btn-delete"
                    onClick={() => handleDelete(goal)}
                    disabled={deletingId === goal._id}
                  >
                    {deletingId === goal._id ? "Deleting..." : "Delete"}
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

export default Savings;
