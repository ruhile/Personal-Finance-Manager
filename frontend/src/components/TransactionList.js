import React from "react";
import { formatCurrency, formatDisplayDate } from "../utils/validation";

const TransactionList = ({
  items = [],
  isLoading = false,
  emptyMessage = "No transactions found.",
  showType = false,
  onEdit,
  onDelete,
  deletingId = null,
}) => {
  if (isLoading) {
    return <p className="tx-state-message">Loading transactions...</p>;
  }

  if (items.length === 0) {
    return <p className="tx-state-message">{emptyMessage}</p>;
  }

  return (
    <div className="tx-table-wrapper">
      <table className="tx-table">
        <thead>
          <tr>
            <th>Title</th>
            {showType && <th>Type</th>}
            <th>Category / Source</th>
            <th>Date</th>
            <th>Amount</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const txType = item.transactionType || (item.source ? "income" : "expense");
            const isIncome = txType === "income";
            const label = isIncome
              ? item.source || "Other"
              : item.category || "Other";
            const itemKey = `${txType}-${item._id}`;

            return (
              <tr key={itemKey}>
                <td>
                  <div className="tx-title-cell">{item.title}</div>
                  {item.notes && <div className="tx-notes-cell">{item.notes}</div>}
                </td>
                {showType && (
                  <td>
                    <span
                      className={`tx-badge ${
                        isIncome ? "tx-badge-income" : "tx-badge-expense"
                      }`}
                    >
                      {isIncome ? "Income" : "Expense"}
                    </span>
                  </td>
                )}
                <td>
                  <span className="tx-badge tx-badge-neutral">{label}</span>
                </td>
                <td>{formatDisplayDate(item.date)}</td>
                <td className={isIncome ? "tx-amount-income" : "tx-amount-expense"}>
                  {isIncome ? "+" : "-"}
                  {formatCurrency(item.amount)}
                </td>
                <td>
                  <div className="tx-row-actions">
                    {onEdit && (
                      <button
                        type="button"
                        className="tx-btn-sm tx-btn-edit"
                        onClick={() => onEdit(item)}
                        disabled={deletingId === item._id}
                      >
                        Edit
                      </button>
                    )}
                    {onDelete && (
                      <button
                        type="button"
                        className="tx-btn-sm tx-btn-delete"
                        onClick={() => onDelete(item)}
                        disabled={deletingId === item._id}
                      >
                        {deletingId === item._id ? "Deleting..." : "Delete"}
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default TransactionList;
