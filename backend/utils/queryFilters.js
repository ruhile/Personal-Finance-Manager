const { validateDate } = require("./validation");

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const buildDateRangeFilter = (startDate, endDate) => {
  const filter = {};

  let start;
  if (startDate !== undefined && startDate !== null && startDate !== "") {
    const startCheck = validateDate(startDate, { fieldName: "Start date" });
    if (!startCheck.valid) {
      return { valid: false, message: startCheck.message };
    }
    start = startCheck.value;
    filter.$gte = start;
  }

  let end;
  if (endDate !== undefined && endDate !== null && endDate !== "") {
    const endCheck = validateDate(endDate, { fieldName: "End date" });
    if (!endCheck.valid) {
      return { valid: false, message: endCheck.message };
    }
    end = endCheck.value;
    if (typeof endDate === "string" && DATE_ONLY_REGEX.test(endDate.trim())) {
      end.setUTCHours(23, 59, 59, 999);
    }
    filter.$lte = end;
  }

  if (start && end && start > end) {
    return { valid: false, message: "Start date cannot be after end date" };
  }

  return {
    valid: true,
    filter: Object.keys(filter).length > 0 ? filter : null,
  };
};

module.exports = {
  buildDateRangeFilter,
};
