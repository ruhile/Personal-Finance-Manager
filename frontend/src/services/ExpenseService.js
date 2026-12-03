import { apiRequest, buildQueryString } from "./api";

export const fetchExpenses = async (filters = {}) => {
  const query = buildQueryString(filters);
  return apiRequest(`/api/expenses${query}`);
};

export const addExpense = async (expense) => {
  return apiRequest("/api/expenses", {
    method: "POST",
    body: expense,
  });
};

export const updateExpense = async (id, updatedExpense) => {
  return apiRequest(`/api/expenses/${id}`, {
    method: "PUT",
    body: updatedExpense,
  });
};

export const deleteExpense = async (id) => {
  return apiRequest(`/api/expenses/${id}`, {
    method: "DELETE",
  });
};
