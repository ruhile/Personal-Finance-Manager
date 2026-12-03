const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const EXPENSE_CATEGORIES = [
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

const INCOME_SOURCES = [
  "Salary",
  "Freelancing",
  "Business",
  "Investments",
  "Other",
];

const validateName = (name) => {
  if (typeof name !== "string" || !name.trim()) {
    return { valid: false, message: "Name is required" };
  }
  const trimmed = name.trim();
  if (trimmed.length > 100) {
    return { valid: false, message: "Name must be 100 characters or fewer" };
  }
  return { valid: true, value: trimmed };
};

const validateEmail = (email) => {
  if (typeof email !== "string" || !email.trim()) {
    return { valid: false, message: "Email is required" };
  }
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_REGEX.test(normalized)) {
    return { valid: false, message: "Please enter a valid email address" };
  }
  return { valid: true, value: normalized };
};

const validatePassword = (password, { requireComplexity = false } = {}) => {
  if (typeof password !== "string" || password.length === 0) {
    return { valid: false, message: "Password is required" };
  }
  if (requireComplexity) {
    if (password.length < 6) {
      return { valid: false, message: "Password must be at least 6 characters long" };
    }
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return {
        valid: false,
        message: "Password must include at least one letter and one number",
      };
    }
  }
  return { valid: true, value: password };
};

const validateTitle = (title, label = "Title") => {
  if (typeof title !== "string" || !title.trim()) {
    return { valid: false, message: `${label} is required` };
  }
  const trimmed = title.trim();
  if (trimmed.length > 100) {
    return {
      valid: false,
      message: `${label} must be 100 characters or fewer`,
    };
  }
  return { valid: true, value: trimmed };
};

const validateExpenseTitle = (title) => validateTitle(title, "Expense title");

const validatePositiveAmount = (amount, label = "Amount") => {
  if (
    amount === undefined ||
    amount === null ||
    amount === "" ||
    typeof amount === "boolean" ||
    Array.isArray(amount)
  ) {
    return {
      valid: false,
      message: `${label} must be a positive number greater than 0`,
    };
  }
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    return {
      valid: false,
      message: `${label} must be a positive number greater than 0`,
    };
  }
  return { valid: true, value: numericAmount };
};

const validateNonNegativeAmount = (amount, label = "Amount") => {
  if (
    amount === undefined ||
    amount === null ||
    amount === "" ||
    typeof amount === "boolean" ||
    Array.isArray(amount)
  ) {
    return {
      valid: false,
      message: `${label} must be a number greater than or equal to 0`,
    };
  }
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    return {
      valid: false,
      message: `${label} must be a number greater than or equal to 0`,
    };
  }
  return { valid: true, value: numericAmount };
};

const validateExpenseCategory = (category, { required = true } = {}) => {
  if (category === undefined || category === null || category === "") {
    if (!required) {
      return { valid: true, value: "Other" };
    }
    return { valid: false, message: "Category is required" };
  }
  if (typeof category !== "string") {
    return { valid: false, message: "Invalid expense category" };
  }
  const trimmed = category.trim();
  if (!EXPENSE_CATEGORIES.includes(trimmed)) {
    return {
      valid: false,
      message: `Category must be one of: ${EXPENSE_CATEGORIES.join(", ")}`,
    };
  }
  return { valid: true, value: trimmed };
};

const validateIncomeSource = (source, { required = false } = {}) => {
  if (source === undefined || source === null || source === "") {
    if (!required) {
      return { valid: true, value: "Other" };
    }
    return { valid: false, message: "Income source is required" };
  }
  if (typeof source !== "string") {
    return { valid: false, message: "Invalid income source" };
  }
  const trimmed = source.trim();
  if (!trimmed && !required) {
    return { valid: true, value: "Other" };
  }
  if (!INCOME_SOURCES.includes(trimmed)) {
    return {
      valid: false,
      message: `Source must be one of: ${INCOME_SOURCES.join(", ")}`,
    };
  }
  return { valid: true, value: trimmed };
};

const validateDate = (value, { required = false, fieldName = "Date" } = {}) => {
  if (value === undefined || value === null || value === "") {
    if (required) {
      return { valid: false, message: `${fieldName} is required` };
    }
    return { valid: true, value: undefined };
  }
  if (
    typeof value === "boolean" ||
    Array.isArray(value) ||
    (typeof value === "object" && !(value instanceof Date))
  ) {
    return { valid: false, message: `${fieldName} must be a valid date` };
  }
  if (typeof value === "string" && !value.trim()) {
    if (required) {
      return { valid: false, message: `${fieldName} is required` };
    }
    return { valid: true, value: undefined };
  }

  const parsed = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return { valid: false, message: `${fieldName} must be a valid date` };
  }
  return { valid: true, value: parsed };
};

const validateNotes = (notes) => {
  if (notes === undefined || notes === null) {
    return { valid: true, value: undefined };
  }
  if (typeof notes !== "string") {
    return { valid: false, message: "Notes must be text" };
  }
  const trimmed = notes.trim();
  if (trimmed.length > 500) {
    return { valid: false, message: "Notes must be 500 characters or fewer" };
  }
  return { valid: true, value: trimmed };
};

const validateMonth = (month) => {
  if (
    month === undefined ||
    month === null ||
    month === "" ||
    typeof month === "boolean" ||
    Array.isArray(month)
  ) {
    return { valid: false, message: "Month must be an integer between 1 and 12" };
  }
  const num = Number(month);
  if (!Number.isInteger(num) || num < 1 || num > 12) {
    return { valid: false, message: "Month must be an integer between 1 and 12" };
  }
  return { valid: true, value: num };
};

const validateYear = (year) => {
  if (
    year === undefined ||
    year === null ||
    year === "" ||
    typeof year === "boolean" ||
    Array.isArray(year)
  ) {
    return { valid: false, message: "Year must be an integer between 2000 and 2100" };
  }
  const num = Number(year);
  if (!Number.isInteger(num) || num < 2000 || num > 2100) {
    return { valid: false, message: "Year must be an integer between 2000 and 2100" };
  }
  return { valid: true, value: num };
};

module.exports = {
  EMAIL_REGEX,
  EXPENSE_CATEGORIES,
  INCOME_SOURCES,
  validateName,
  validateEmail,
  validatePassword,
  validateTitle,
  validateExpenseTitle,
  validatePositiveAmount,
  validateNonNegativeAmount,
  validateExpenseCategory,
  validateIncomeSource,
  validateDate,
  validateNotes,
  validateMonth,
  validateYear,
};
