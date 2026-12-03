import { apiRequest } from "./api";

export const fetchFinancialSummary = async () => {
  return apiRequest("/api/summary");
};
