const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const { getJwtSecret } = require("../config/env");
const { authLimiter } = require("../middleware/rateLimiter");
const {
  validateName,
  validateEmail,
  validatePassword,
} = require("../utils/validation");

const createAuthRouter = (limiter = authLimiter) => {
  const router = express.Router();

  // Register User
  router.post("/register", limiter, async (req, res, next) => {
    const { name, email, password } = req.body;

    const nameCheck = validateName(name);
    if (!nameCheck.valid) {
      return res.status(400).json({ message: nameCheck.message });
    }

    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) {
      return res.status(400).json({ message: emailCheck.message });
    }

    const passwordCheck = validatePassword(password, {
      requireComplexity: true,
    });
    if (!passwordCheck.valid) {
      return res.status(400).json({ message: passwordCheck.message });
    }

    try {
      const existingUser = await User.findOne({ email: emailCheck.value });
      if (existingUser) {
        return res.status(400).json({ message: "User already exists" });
      }

      const hashedPassword = await bcrypt.hash(passwordCheck.value, 10);
      const newUser = new User({
        name: nameCheck.value,
        email: emailCheck.value,
        password: hashedPassword,
      });
      await newUser.save();

      res.status(201).json({ message: "User registered successfully" });
    } catch (err) {
      if (err.code === 11000) {
        return res.status(400).json({ message: "User already exists" });
      }
      if (err.name === "ValidationError") {
        return res.status(400).json({ message: err.message });
      }
      return next(err);
    }
  });

  // Login User
  router.post("/login", limiter, async (req, res, next) => {
    const { email, password } = req.body;

    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) {
      return res.status(400).json({ message: emailCheck.message });
    }

    const passwordCheck = validatePassword(password);
    if (!passwordCheck.valid) {
      return res.status(400).json({ message: passwordCheck.message });
    }

    try {
      const user = await User.findOne({ email: emailCheck.value });
      if (!user) {
        return res.status(400).json({ message: "User not found" });
      }

      const isMatch = await bcrypt.compare(passwordCheck.value, user.password);
      if (!isMatch) {
        return res.status(400).json({ message: "Invalid credentials" });
      }

      const token = jwt.sign({ id: user._id }, getJwtSecret(), {
        expiresIn: "1h",
      });
      res.json({ token });
    } catch (err) {
      return next(err);
    }
  });

  return router;
};

const router = createAuthRouter();
router.createAuthRouter = createAuthRouter;

module.exports = router;
