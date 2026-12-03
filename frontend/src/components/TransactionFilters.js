import React from "react";
import { EXPENSE_CATEGORIES, INCOME_SOURCES } from "../utils/validation";

const TransactionFilters = ({
  mode = "expense",
  filters,
  onChange,
  onReset,
}) => {
  const handleFieldChange = (field) => (e) => {
    onChange({ ...filters, [field]: e.target.value });
  };

  return (
    <div className="tx-filters">
      {mode === "all" && (
        <div className="tx-field">
          <label htmlFor="filter-type">Type</label>
          <select
            id="filter-type"
            value={filters.type || "All"}
            onChange={handleFieldChange("type")}
          >
            <option value="All">All Types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income</option>
          </select>
        </div>
      )}

      {(mode === "expense" || (mode === "all" && filters.type !== "income")) && (
        <div className="tx-field">
          <label htmlFor="filter-category">Category</label>
          <select
            id="filter-category"
            value={filters.category || "All"}
            onChange={handleFieldChange("category")}
          >
            <option value="All">All Categories</option>
            {EXPENSE_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
        </div>
      )}

      {(mode === "income" || (mode === "all" && filters.type !== "expense")) && (
        <div className="tx-field">
          <label htmlFor="filter-source">Source</label>
          <select
            id="filter-source"
            value={filters.source || "All"}
            onChange={handleFieldChange("source")}
          >
            <option value="All">All Sources</option>
            {INCOME_SOURCES.map((source) => (
              <option key={source} value={source}>
                {source}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="tx-field">
        <label htmlFor="filter-start-date">From Date</label>
        <input
          id="filter-start-date"
          type="date"
          value={filters.startDate || ""}
          onChange={handleFieldChange("startDate")}
        />
      </div>

      <div className="tx-field">
        <label htmlFor="filter-end-date">To Date</label>
        <input
          id="filter-end-date"
          type="date"
          value={filters.endDate || ""}
          onChange={handleFieldChange("endDate")}
        />
      </div>

      <div className="tx-filter-reset">
        <button type="button" className="tx-btn tx-btn-secondary" onClick={onReset}>
          Reset Filters
        </button>
      </div>
    </div>
  );
};

export default TransactionFilters;
