import { apiRequest, buildQueryString } from "./api";

export const fetchIncome = async (filters = {}) => {
  const query = buildQueryString(filters);
  return apiRequest(`/api/income${query}`);
};

export const addIncome = async (income) => {
  return apiRequest("/api/income", {
    method: "POST",
    body: income,
  });
};

export const updateIncome = async (id, updatedIncome) => {
  return apiRequest(`/api/income/${id}`, {
    method: "PUT",
    body: updatedIncome,
  });
};

export const deleteIncome = async (id) => {
  return apiRequest(`/api/income/${id}`, {
    method: "DELETE",
  });
};
