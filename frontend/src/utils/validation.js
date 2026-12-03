const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const EXPENSE_CATEGORIES = [
  "Food",
  "Transportation",
  "Shopping",
  "Bills",
  "Entertainment",
  "Health",
  "Education",
  "Housing",
  "Other",
];

export const INCOME_SOURCES = [
  "Salary",
  "Freelancing",
  "Business",
  "Investments",
  "Other",
];

export const validateName = (name) => {
  if (typeof name !== "string" || !name.trim()) {
    return { valid: false, message: "Name is required." };
  }
  const trimmed = name.trim();
  if (trimmed.length > 100) {
    return { valid: false, message: "Name must be 100 characters or fewer." };
  }
  return { valid: true, value: trimmed };
};

export const validateEmail = (email) => {
  if (typeof email !== "string" || !email.trim()) {
    return { valid: false, message: "Email is required." };
  }
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalized)) {
    return { valid: false, message: "Please enter a valid email address." };
  }
  return { valid: true, value: normalized };
};

export const validatePassword = (password, { requireComplexity = false } = {}) => {
  if (typeof password !== "string" || password.length === 0) {
    return { valid: false, message: "Password is required." };
  }
  if (requireComplexity) {
    if (password.length < 6) {
      return {
        valid: false,
        message: "Password must be at least 6 characters long.",
      };
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return {
        valid: false,
        message: "Password must include at least one letter and one number.",
      };
    }
  }
  return { valid: true, value: password };
};

export const validateTitle = (title, label = "Title") => {
  if (typeof title !== "string" || !title.trim()) {
    return { valid: false, message: `${label} is required.` };
  }
  const trimmed = title.trim();
  if (trimmed.length > 100) {
    return {
      valid: false,
      message: `${label} must be 100 characters or fewer.`,
    };
  }
  return { valid: true, value: trimmed };
};

export const validateExpenseTitle = (title) =>
  validateTitle(title, "Expense title");

export const validatePositiveAmount = (amount, label = "Amount") => {
  if (amount === undefined || amount === null || String(amount).trim() === "") {
    return {
      valid: false,
      message: `${label} must be a positive number greater than 0.`,
    };
  }
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return {
      valid: false,
      message: `${label} must be a positive number greater than 0.`,
    };
  }
  return { valid: true, value: numericAmount };
};

export const validateNonNegativeAmount = (amount, label = "Amount") => {
  if (amount === undefined || amount === null || String(amount).trim() === "") {
    return {
      valid: false,
      message: `${label} must be a number greater than or equal to 0.`,
    };
  }
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    return {
      valid: false,
      message: `${label} must be a number greater than or equal to 0.`,
    };
  }
  return { valid: true, value: numericAmount };
};

export const validateMonth = (month) => {
  if (month === undefined || month === null || String(month).trim() === "") {
    return { valid: false, message: "Month must be between 1 and 12." };
  }
  const num = Number(month);
  if (!Number.isInteger(num) || num < 1 || num > 12) {
    return { valid: false, message: "Month must be between 1 and 12." };
  }
  return { valid: true, value: num };
};

export const validateYear = (year) => {
  if (year === undefined || year === null || String(year).trim() === "") {
    return { valid: false, message: "Year must be between 2000 and 2100." };
  }
  const num = Number(year);
  if (!Number.isInteger(num) || num < 2000 || num > 2100) {
    return { valid: false, message: "Year must be between 2000 and 2100." };
  }
  return { valid: true, value: num };
};

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const formatMonthYear = (month, year) => {
  const label = MONTH_NAMES[Number(month) - 1] || `Month ${month}`;
  return `${label} ${year}`;
};

export const validateExpenseCategory = (category, { required = true } = {}) => {
  if (category === undefined || category === null || String(category).trim() === "") {
    if (!required) {
      return { valid: true, value: "Other" };
    }
    return { valid: false, message: "Category is required." };
  }
  const trimmed = String(category).trim();
  if (!EXPENSE_CATEGORIES.includes(trimmed)) {
    return { valid: false, message: "Please select a valid category." };
  }
  return { valid: true, value: trimmed };
};

export const validateIncomeSource = (source, { required = false } = {}) => {
  if (source === undefined || source === null || String(source).trim() === "") {
    if (!required) {
      return { valid: true, value: "Other" };
    }
    return { valid: false, message: "Source is required." };
  }
  const trimmed = String(source).trim();
  if (!INCOME_SOURCES.includes(trimmed)) {
    return { valid: false, message: "Please select a valid income source." };
  }
  return { valid: true, value: trimmed };
};

export const validateDate = (value, { required = false, fieldName = "Date" } = {}) => {
  if (value === undefined || value === null || String(value).trim() === "") {
    if (required) {
      return { valid: false, message: `${fieldName} is required.` };
    }
    return { valid: true, value: undefined };
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { valid: false, message: `${fieldName} must be a valid date.` };
  }
  return { valid: true, value: String(value).trim() };
};

export const validateNotes = (notes) => {
  if (notes === undefined || notes === null) {
    return { valid: true, value: "" };
  }
  const trimmed = String(notes).trim();
  if (trimmed.length > 500) {
    return {
      valid: false,
      message: "Notes must be 500 characters or fewer.",
    };
  }
  return { valid: true, value: trimmed };
};

export const formatCurrency = (amount) => {
  const num = Number(amount);
  const safe = Number.isFinite(num) ? num : 0;
  const abs = Math.abs(safe);
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return safe < 0 ? `-₹${formatted}` : `₹${formatted}`;
};

export const formatDisplayDate = (value) => {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};

export const toDateInputValue = (value) => {
  const parsed = value ? new Date(value) : new Date();
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString().slice(0, 10);
  }
  return parsed.toISOString().slice(0, 10);
};
