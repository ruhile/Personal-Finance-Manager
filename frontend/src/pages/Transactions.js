import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  fetchExpenses,
  updateExpense,
  deleteExpense,
} from "../services/ExpenseService";
import {
  fetchIncome,
  updateIncome,
  deleteIncome,
} from "../services/IncomeService";
import { clearStoredToken, getStoredToken } from "../services/api";
import { formatCurrency } from "../utils/validation";
import TransactionForm from "../components/TransactionForm";
import TransactionFilters from "../components/TransactionFilters";
import TransactionList from "../components/TransactionList";
import "./Transactions.css";

const INITIAL_FILTERS = {
  type: "All",
  category: "All",
  source: "All",
  startDate: "",
  endDate: "",
};

const Transactions = () => {
  const navigate = useNavigate();

  const [transactions, setTransactions] = useState([]);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [editingItem, setEditingItem] = useState(null);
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

  const loadTransactions = useCallback(async () => {
    if (!getStoredToken()) {
      navigate("/login");
      return;
    }

    if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
      setError("From Date cannot be after To Date.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const shouldFetchExpenses = filters.type === "All" || filters.type === "expense";
      const shouldFetchIncome = filters.type === "All" || filters.type === "income";

      const [expenseData, incomeData] = await Promise.all([
        shouldFetchExpenses
          ? fetchExpenses({
              category: filters.category,
              startDate: filters.startDate,
              endDate: filters.endDate,
            })
          : Promise.resolve([]),
        shouldFetchIncome
          ? fetchIncome({
              source: filters.source,
              startDate: filters.startDate,
              endDate: filters.endDate,
            })
          : Promise.resolve([]),
      ]);

      const combined = [
        ...(Array.isArray(expenseData) ? expenseData : []).map((item) => ({
          ...item,
          transactionType: "expense",
        })),
        ...(Array.isArray(incomeData) ? incomeData : []).map((item) => ({
          ...item,
          transactionType: "income",
        })),
      ].sort((a, b) => {
        const diff = new Date(b.date).getTime() - new Date(a.date).getTime();
        if (diff !== 0) return diff;
        return String(b._id).localeCompare(String(a._id));
      });

      setTransactions(combined);
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || "Failed to load transactions.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [filters, handleAuthError, navigate]);

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  const netTotal = useMemo(
    () =>
      transactions.reduce((sum, item) => {
        const val = Number(item.amount) || 0;
        return item.transactionType === "income" ? sum + val : sum - val;
      }, 0),
    [transactions]
  );

  const handleUpdate = async (payload) => {
    if (!editingItem) return false;
    setError("");
    setSuccess("");
    setIsSubmitting(true);

    try {
      if (editingItem.transactionType === "income") {
        await updateIncome(editingItem._id, payload);
      } else {
        await updateExpense(editingItem._id, payload);
      }
      setEditingItem(null);
      setSuccess("Transaction updated successfully.");
      await loadTransactions();
      return true;
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || "Failed to update transaction.");
      }
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.title}"? This action cannot be undone.`)) {
      return;
    }

    setError("");
    setSuccess("");
    setDeletingId(item._id);

    try {
      if (item.transactionType === "income") {
        await deleteIncome(item._id);
      } else {
        await deleteExpense(item._id);
      }
      if (editingItem && editingItem._id === item._id) {
        setEditingItem(null);
      }
      setSuccess(`Deleted "${item.title}".`);
      await loadTransactions();
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || "Failed to delete transaction.");
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="tx-page">
      <div className="tx-header">
        <div>
          <h2>All Transactions</h2>
          <p style={{ margin: "4px 0 0", color: "#6b7280", fontSize: "0.9rem" }}>
            Showing {transactions.length} record(s) | Net: {formatCurrency(netTotal)}
          </p>
        </div>
        <div className="tx-header-links">
          <Link to="/income" className="tx-link-btn">
            Manage Income
          </Link>
          <Link to="/expenses" className="tx-link-btn">
            Manage Expenses
          </Link>
        </div>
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

      {editingItem && (
        <section className="tx-section">
          <h3>
            Edit {editingItem.transactionType === "income" ? "Income" : "Expense"}
          </h3>
          <TransactionForm
            type={editingItem.transactionType}
            initialData={editingItem}
            onSubmit={handleUpdate}
            onCancel={() => setEditingItem(null)}
            isSubmitting={isSubmitting}
          />
        </section>
      )}

      <section className="tx-section">
        <h3>Filter Transactions</h3>
        <TransactionFilters
          mode="all"
          filters={filters}
          onChange={setFilters}
          onReset={() => setFilters(INITIAL_FILTERS)}
        />
      </section>

      <TransactionList
        items={transactions}
        isLoading={isLoading}
        showType={true}
        emptyMessage="No transactions match the selected filters."
        onEdit={(item) => {
          setSuccess("");
          setError("");
          setEditingItem(item);
        }}
        onDelete={handleDelete}
        deletingId={deletingId}
      />
    </div>
  );
};

export default Transactions;
