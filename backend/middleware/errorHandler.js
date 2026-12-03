const notFoundHandler = (req, res) => {
  res.status(404).json({ message: "Route not found" });
};

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (
    err instanceof SyntaxError &&
    err.status === 400 &&
    ("body" in err || err.type === "entity.parse.failed")
  ) {
    return res.status(400).json({ message: "Invalid JSON payload" });
  }

  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Invalid JSON payload" });
  }

  if (err.statusCode === 403 || err.message === "Not allowed by CORS") {
    return res.status(403).json({ message: "Not allowed by CORS" });
  }

  if (err.name === "ValidationError") {
    return res.status(400).json({ message: err.message });
  }

  if (err.name === "CastError") {
    return res.status(400).json({ message: "Invalid identifier format" });
  }

  const statusCode = err.statusCode || err.status || 500;
  if (statusCode >= 500) {
    console.error("Unhandled server error:", err);
    return res.status(statusCode).json({ message: "Server Error" });
  }

  return res.status(statusCode).json({ message: err.message || "Bad request" });
};

module.exports = {
  notFoundHandler,
  errorHandler,
};
