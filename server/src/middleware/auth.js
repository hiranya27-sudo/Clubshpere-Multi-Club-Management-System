import jwt from "jsonwebtoken";
import ClubMembership from "../models/ClubMembership.js";

export function requireAuth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) {
    return res.status(401).json({ message: "Authentication required" });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired token" });
  }
}

export function requireClubRole(...allowedRoles) {
  return async (req, res, next) => {
    try {
      const clubId =
        req.params.clubId ||
        req.headers["x-club-id"] ||
        req.body?.clubId;

      if (!clubId) {
        return res.status(400).json({ message: "clubId is required" });
      }

      const membership = await ClubMembership.findOne({
        userId: req.user.id,
        clubId,
        status: "active",
      });

      if (!membership || !allowedRoles.includes(membership.role)) {
        return res.status(403).json({
          message: "Forbidden: insufficient club permissions",
        });
      }

      req.membership = membership;
      req.clubId = membership.clubId;
      next();
    } catch (error) {
      next(error);
    }
  };
}

