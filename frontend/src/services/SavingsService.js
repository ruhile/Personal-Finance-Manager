import { apiRequest } from "./api";

export const fetchSavings = async () => {
  return apiRequest("/api/savings");
};

export const addSavingsGoal = async (goal) => {
  return apiRequest("/api/savings", {
    method: "POST",
    body: goal,
  });
};

export const updateSavingsGoal = async (id, updatedGoal) => {
  return apiRequest(`/api/savings/${id}`, {
    method: "PUT",
    body: updatedGoal,
  });
};

export const deleteSavingsGoal = async (id) => {
  return apiRequest(`/api/savings/${id}`, {
    method: "DELETE",
  });
};
