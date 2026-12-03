import React, { useEffect, useState } from "react";
import {
  EXPENSE_CATEGORIES,
  INCOME_SOURCES,
  toDateInputValue,
  validateDate,
  validateExpenseCategory,
  validateIncomeSource,
  validateNotes,
  validatePositiveAmount,
  validateTitle,
} from "../utils/validation";

const TransactionForm = ({
  type = "expense",
  initialData = null,
  onSubmit,
  onCancel,
  isSubmitting = false,
}) => {
  const isExpense = type === "expense";
  const classificationOptions = isExpense ? EXPENSE_CATEGORIES : INCOME_SOURCES;
  const defaultClassification = isExpense ? "Food" : "Salary";

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [classification, setClassification] = useState(defaultClassification);
  const [date, setDate] = useState(toDateInputValue());
  const [notes, setNotes] = useState("");
  const [validationError, setValidationError] = useState("");

  useEffect(() => {
    setValidationError("");
    if (initialData) {
      setTitle(initialData.title || "");
      setAmount(
        initialData.amount !== undefined ? String(initialData.amount) : ""
      );
      setClassification(
        isExpense
          ? initialData.category || "Other"
          : initialData.source || "Other"
      );
      setDate(toDateInputValue(initialData.date));
      setNotes(initialData.notes || "");
    } else {
      setTitle("");
      setAmount("");
      setClassification(defaultClassification);
      setDate(toDateInputValue());
      setNotes("");
    }
  }, [initialData, isExpense, defaultClassification]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setValidationError("");

    const titleCheck = validateTitle(
      title,
      isExpense ? "Expense title" : "Income title"
    );
    if (!titleCheck.valid) {
      setValidationError(titleCheck.message);
      return;
    }

    const amountCheck = validatePositiveAmount(amount);
    if (!amountCheck.valid) {
      setValidationError(amountCheck.message);
      return;
    }

    const classCheck = isExpense
      ? validateExpenseCategory(classification, { required: true })
      : validateIncomeSource(classification, { required: false });
    if (!classCheck.valid) {
      setValidationError(classCheck.message);
      return;
    }

    const dateCheck = validateDate(date, { required: true, fieldName: "Date" });
    if (!dateCheck.valid) {
      setValidationError(dateCheck.message);
      return;
    }

    const notesCheck = validateNotes(notes);
    if (!notesCheck.valid) {
      setValidationError(notesCheck.message);
      return;
    }

    const payload = {
      title: titleCheck.value,
      amount: amountCheck.value,
      date: dateCheck.value,
      notes: notesCheck.value,
      ...(isExpense
        ? { category: classCheck.value }
        : { source: classCheck.value }),
    };

    const succeeded = await onSubmit(payload);
    if (succeeded && !initialData) {
      setTitle("");
      setAmount("");
      setClassification(defaultClassification);
      setDate(toDateInputValue());
      setNotes("");
    }
  };

  const titleId = `${type}-title-input`;
  const amountId = `${type}-amount-input`;
  const classId = `${type}-classification-input`;
  const dateId = `${type}-date-input`;
  const notesId = `${type}-notes-input`;

  return (
    <form onSubmit={handleSubmit} className="tx-form" noValidate>
      {validationError && (
        <p className="tx-alert tx-alert-error" role="alert">
          {validationError}
        </p>
      )}
      <div className="tx-form-grid">
        <div className="tx-field">
          <label htmlFor={titleId}>Title</label>
          <input
            id={titleId}
            type="text"
            placeholder={isExpense ? "e.g., Groceries" : "e.g., Monthly Salary"}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={100}
            required
          />
        </div>

        <div className="tx-field">
          <label htmlFor={amountId}>Amount (₹)</label>
          <input
            id={amountId}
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
          <label htmlFor={classId}>{isExpense ? "Category" : "Source"}</label>
          <select
            id={classId}
            value={classification}
            onChange={(e) => setClassification(e.target.value)}
          >
            {classificationOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>

        <div className="tx-field">
          <label htmlFor={dateId}>Date</label>
          <input
            id={dateId}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
          />
        </div>
      </div>

      <div className="tx-field">
        <label htmlFor={notesId}>Notes (optional)</label>
        <input
          id={notesId}
          type="text"
          placeholder="Optional notes"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={500}
        />
      </div>

      <div className="tx-form-actions">
        <button type="submit" className="tx-btn tx-btn-primary" disabled={isSubmitting}>
          {isSubmitting
            ? "Saving..."
            : initialData
            ? `Update ${isExpense ? "Expense" : "Income"}`
            : `Add ${isExpense ? "Expense" : "Income"}`}
        </button>
        {initialData && onCancel && (
          <button
            type="button"
            className="tx-btn tx-btn-secondary"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  );
};

export default TransactionForm;
