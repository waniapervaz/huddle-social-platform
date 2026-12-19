
const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const makeToken = (id) =>
  jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "7d" });

const publicUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  bio: user.bio,
  avatar: user.avatar,
  followers: user.followers,
  following: user.following
});

// REGISTER
router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({
        message: "Name, email and password are required."
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        message: "Password must be at least 6 characters."
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await User.findOne({
      email: normalizedEmail
    });

    if (existingUser) {
      return res.status(409).json({
        message: "This email is already registered."
      });
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: hashedPassword
    });

    res.status(201).json({
      message: "Account created successfully.",
      user: publicUser(user)
    });

  } catch (error) {
    res.status(500).json({
      message: "Could not create account."
    });
  }
});

// LOGIN
router.post("/login", async (req, res) => {
  try {
    const email = (req.body.email || "").toLowerCase().trim();

    const user = await User.findOne({ email });

    if (!user || !(await bcrypt.compare(
      req.body.password || "",
      user.password
    ))) {
      return res.status(401).json({
        message: "Incorrect email or password."
      });
    }

    res.json({
      token: makeToken(user._id),
      user: publicUser(user)
    });

  } catch (error) {
    res.status(500).json({
      message: "Could not log in."
    });
  }
});

module.exports = router;
