import express from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import ClubMembership from "../models/ClubMembership.js";
import Club from "../models/Club.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

router.post("/register", async (req, res, next) => {
  try {
    const name = req.body.name?.trim();
    const email = req.body.email?.trim().toLowerCase();
    const password = req.body.password;

    if (!name || !email || !password || password.length < 8) {
      return res.status(400).json({
        message: "Name, email, and a password of at least 8 characters are required",
      });
    }

    if (await User.exists({ email })) {
      return res.status(409).json({ message: "Email is already registered" });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({ name, email, passwordHash });

    res.status(201).json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const password = req.body.password;
    const user = await User.findOne({ email }).select("+passwordHash");

    if (!user || !(await bcrypt.compare(password || "", user.passwordHash))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: "8h" }
    );

    res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
      },
    });
  } catch (error) {
    next(error);
  }
});

router.get("/memberships", requireAuth, async (req, res, next) => {
  try {
    const memberships = await ClubMembership.find({
      userId: req.user.id,
      status: "active",
    }).populate("clubId", "name sport isActive");

    res.json({ memberships });
  } catch (error) {
    next(error);
  }
});

router.get("/context", requireAuth, async (req, res, next) => {
  try {
    const memberships = await ClubMembership.find({
      userId: req.user.id,
      status: "active",
    }).populate("clubId", "name sport isActive");

    const activeMemberships = memberships
      .filter((membership) => membership.clubId?.isActive)
      .map((membership) => ({
        club: membership.clubId,
        role: membership.role,
        joinedAt: membership.joinedAt,
      }));

    res.json({ memberships: activeMemberships });
  } catch (error) {
    next(error);
  }
});

router.post("/active-club", requireAuth, async (req, res, next) => {
  try {
    const clubId = req.body?.clubId;

    if (!clubId) {
      return res.status(400).json({ message: "clubId is required" });
    }

    const membership = await ClubMembership.findOne({
      userId: req.user.id,
      clubId,
      status: "active",
    }).populate("clubId", "name sport isActive");

    if (!membership || !membership.clubId?.isActive) {
      return res.status(403).json({
        message: "You are not an active member of this club",
      });
    }

    res.json({
      activeClub: membership.clubId,
      role: membership.role,
    });
  } catch (error) {
    next(error);
  }
});

export default router;