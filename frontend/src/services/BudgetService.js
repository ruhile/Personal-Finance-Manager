import { apiRequest, buildQueryString } from "./api";

export const fetchBudgets = async (filters = {}) => {
  const query = buildQueryString(filters);
  return apiRequest(`/api/budgets${query}`);
};

export const addBudget = async (budget) => {
  return apiRequest("/api/budgets", {
    method: "POST",
    body: budget,
  });
};

export const updateBudget = async (id, updatedBudget) => {
  return apiRequest(`/api/budgets/${id}`, {
    method: "PUT",
    body: updatedBudget,
  });
};

export const deleteBudget = async (id) => {
  return apiRequest(`/api/budgets/${id}`, {
    method: "DELETE",
  });
};
