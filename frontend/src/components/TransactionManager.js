import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  fetchExpenses,
  addExpense,
  updateExpense,
  deleteExpense,
} from "../services/ExpenseService";
import {
  fetchIncome,
  addIncome,
  updateIncome,
  deleteIncome,
} from "../services/IncomeService";
import { clearStoredToken, getStoredToken } from "../services/api";
import { formatCurrency } from "../utils/validation";
import TransactionForm from "./TransactionForm";
import TransactionFilters from "./TransactionFilters";
import TransactionList from "./TransactionList";
import "../pages/Transactions.css";

const INITIAL_FILTERS = {
  category: "All",
  source: "All",
  startDate: "",
  endDate: "",
};

const TransactionManager = ({ type = "expense" }) => {
  const isExpense = type === "expense";
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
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

  const loadItems = useCallback(async () => {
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
      const query = {
        startDate: filters.startDate,
        endDate: filters.endDate,
        ...(isExpense
          ? { category: filters.category }
          : { source: filters.source }),
      };
      const data = isExpense
        ? await fetchExpenses(query)
        : await fetchIncome(query);
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || `Failed to load ${type} records.`);
      }
    } finally {
      setIsLoading(false);
    }
  }, [filters, handleAuthError, isExpense, navigate, type]);

  useEffect(() => {
    loadItems();
  }, [loadItems]);

  const totalAmount = useMemo(
    () => items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0),
    [items]
  );

  const handleSave = async (payload) => {
    setError("");
    setSuccess("");
    setIsSubmitting(true);
    try {
      if (editingItem) {
        if (isExpense) {
          await updateExpense(editingItem._id, payload);
        } else {
          await updateIncome(editingItem._id, payload);
        }
        setEditingItem(null);
        setSuccess(
          `${isExpense ? "Expense" : "Income"} updated successfully.`
        );
      } else {
        if (isExpense) {
          await addExpense(payload);
        } else {
          await addIncome(payload);
        }
        setSuccess(`${isExpense ? "Expense" : "Income"} added successfully.`);
      }
      await loadItems();
      return true;
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || `Failed to save ${type}.`);
      }
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (item) => {
    const label = isExpense ? "expense" : "income record";
    if (!window.confirm(`Delete "${item.title}"? This action cannot be undone.`)) {
      return;
    }

    setError("");
    setSuccess("");
    setDeletingId(item._id);
    try {
      if (isExpense) {
        await deleteExpense(item._id);
      } else {
        await deleteIncome(item._id);
      }
      if (editingItem && editingItem._id === item._id) {
        setEditingItem(null);
      }
      setSuccess(`Deleted ${label} "${item.title}".`);
      await loadItems();
    } catch (err) {
      if (!handleAuthError(err)) {
        setError(err.message || `Failed to delete ${label}.`);
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="tx-page">
      <div className="tx-header">
        <h2>{isExpense ? "Expense Management" : "Income Management"}</h2>
        <div className="tx-summary-pill">
          Total ({items.length}): {formatCurrency(totalAmount)}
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

      <section className="tx-section">
        <h3>
          {editingItem
            ? `Edit ${isExpense ? "Expense" : "Income"}`
            : `Add ${isExpense ? "Expense" : "Income"}`}
        </h3>
        <TransactionForm
          type={type}
          initialData={editingItem}
          onSubmit={handleSave}
          onCancel={() => setEditingItem(null)}
          isSubmitting={isSubmitting}
        />
      </section>

      <section className="tx-section">
        <h3>Filter {isExpense ? "Expenses" : "Income"}</h3>
        <TransactionFilters
          mode={type}
          filters={filters}
          onChange={setFilters}
          onReset={() => setFilters(INITIAL_FILTERS)}
        />
      </section>

      <TransactionList
        items={items.map((item) => ({ ...item, transactionType: type }))}
        isLoading={isLoading}
        emptyMessage={
          isExpense
            ? "No expenses found for the selected filters."
            : "No income records found for the selected filters."
        }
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

export default TransactionManager;
