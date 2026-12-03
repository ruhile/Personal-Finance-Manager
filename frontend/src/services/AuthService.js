import {
  apiRequest,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
} from "./api";

export const loginUser = async ({ email, password }) => {
  const data = await apiRequest("/api/auth/login", {
    method: "POST",
    body: { email, password },
    auth: false,
  });
  if (data && data.token) {
    setStoredToken(data.token);
  }
  return data;
};

export const registerUser = async ({ name, email, password }) => {
  return apiRequest("/api/auth/register", {
    method: "POST",
    body: { name, email, password },
    auth: false,
  });
};

export const logoutUser = () => {
  clearStoredToken();
};

export { getStoredToken, clearStoredToken };
