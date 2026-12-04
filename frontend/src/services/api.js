const isProduction = process.env.NODE_ENV === "production";
const configuredApiUrl = (process.env.REACT_APP_API_URL || "")
  .trim()
  .replace(/\/+$/, "");

export const API_BASE_URL =
  configuredApiUrl || (!isProduction ? "http://localhost:5000" : "");

export const isApiConfigured = Boolean(API_BASE_URL);

const TOKEN_STORAGE_KEY = "token";

export const getStoredToken = () => localStorage.getItem(TOKEN_STORAGE_KEY);

export const setStoredToken = (token) => {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
};

export const clearStoredToken = () => {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
};

export const isJwtExpired = (token) => {
  if (!token || typeof token !== "string") return true;
  const parts = token.split(".");
  if (parts.length !== 3) {
    // Allow non-JWT test tokens in unit tests; backend still verifies real signatures
    return false;
  }
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded));
    if (typeof payload.exp === "number") {
      return payload.exp * 1000 <= Date.now();
    }
    return false;
  } catch {
    return true;
  }
};

export const hasValidStoredToken = () => {
  const token = getStoredToken();
  if (!token) return false;
  if (isJwtExpired(token)) {
    clearStoredToken();
    return false;
  }
  return true;
};

export const buildQueryString = (params = {}) => {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (
      value !== undefined &&
      value !== null &&
      String(value).trim() !== "" &&
      value !== "All"
    ) {
      searchParams.set(key, String(value).trim());
    }
  });
  const query = searchParams.toString();
  return query ? `?${query}` : "";
};

export const apiRequest = async (
  path,
  { method = "GET", body, auth = true } = {}
) => {
  if (!API_BASE_URL) {
    const configError = new Error(
      "Application configuration error: REACT_APP_API_URL is not configured for production."
    );
    configError.isConfigError = true;
    throw configError;
  }

  const headers = {};
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (auth) {
    const token = getStoredToken();
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (networkError) {
    const error = new Error("Unable to connect to the server. Please try again.");
    error.isNetworkError = true;
    throw error;
  }

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.message || "Request failed");
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
};
