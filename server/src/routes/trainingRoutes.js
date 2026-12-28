import Attendance from "../models/Attendance.js";

import express from "express";
import mongoose from "mongoose";
import TrainingSession from "../models/TrainingSession.js";
import ClubMembership from "../models/ClubMembership.js";
import { createAttendanceQrToken, verifyAttendanceQrToken } from "../utils/attendanceQrToken.js";
import {
  requireAuth,
  requireClubRole,
} from "../middleware/auth.js";
import { CLUB_ROLE_GROUP } from "../constants/clubRoles.js";

const router = express.Router();

// All active club members can view training sessions.
const canView = requireClubRole(...CLUB_ROLE_GROUP.VIEW);

// Only Club Admins and Coaches can manage sessions.
const canManage = requireClubRole(
  ...CLUB_ROLE_GROUP.MANAGE_TRAINING_AND_EVENTS
);

// Authentication is required for all routes.
router.use(requireAuth);


// ==========================================
// CREATE: Add a new training session
// ==========================================

router.post("/", canManage, async (req, res, next) => {
  try {
    const {
      title,
      description,
      location,
      startTime,
      endTime,
    } = req.body;

    const start = new Date(startTime);
    const end = new Date(endTime);

    if (
      !title ||
      !location ||
      !startTime ||
      !endTime ||
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      end <= start
    ) {
      return res.status(400).json({
        message: "Valid session details and times are required",
      });
    }

    const session = await TrainingSession.create({
      clubId: req.clubId,
      title,
      description,
      location,
      startTime: start,
      endTime: end,
      createdBy: req.user.id,
    });

    res.status(201).json({ session });
  } catch (error) {
    next(error);
  }
});


// ==========================================
// READ: List training sessions
// ==========================================

router.get("/", canView, async (req, res, next) => {
  try {
    const sessions = await TrainingSession.find({
      clubId: req.clubId,
    }).sort({ startTime: 1 });

    res.json({ sessions });
  } catch (error) {
    next(error);
  }
});


// ==========================================
// WEEK 2 - MEMBER 3
// LIST AVAILABLE COACHES
// Club Admin only
// ==========================================

router.get(
  "/coaches",
  requireClubRole("Club Admin"),
  async (req, res, next) => {
    try {
      const memberships = await ClubMembership.find({
        clubId: req.clubId,
        role: "Coach",
        status: "active",
      }).populate("userId", "name email");

      const coaches = memberships
        .filter((membership) => membership.userId)
        .map((membership) => ({
          _id: membership.userId._id,
          name: membership.userId.name,
          email: membership.userId.email,
        }));

      res.json({ coaches });
    } catch (error) {
      next(error);
    }
  }
);


// ==========================================
// READ: View a particular session
// ==========================================

router.get("/:id", canView, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid session ID",
      });
    }

    const session = await TrainingSession.findOne({
      _id: req.params.id,
      clubId: req.clubId,
    });

    if (!session) {
      return res.status(404).json({
        message: "Training session not found",
      });
    }

    res.json({ session });
  } catch (error) {
    next(error);
  }
});


// ==========================================
// UPDATE: Change a training session
// ==========================================

router.patch("/:id", canManage, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid session ID",
      });
    }

    const session = await TrainingSession.findOne({
      _id: req.params.id,
      clubId: req.clubId,
    });

    if (!session) {
      return res.status(404).json({
        message: "Training session not found",
      });
    }

    const allowedFields = [
      "title",
      "description",
      "location",
      "startTime",
      "endTime",
    ];

    const changes = {};

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        changes[field] = req.body[field];
      }
    }

    const start = new Date(
      changes.startTime ?? session.startTime
    );

    const end = new Date(
      changes.endTime ?? session.endTime
    );

    if (
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      end <= start
    ) {
      return res.status(400).json({
        message: "End time must be after start time",
      });
    }

    Object.assign(session, changes);
    await session.save();

    res.json({ session });
  } catch (error) {
    next(error);
  }
});


// ==========================================
// DELETE: Remove a training session
// ==========================================

router.delete("/:id", canManage, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        message: "Invalid session ID",
      });
    }

    const session = await TrainingSession.findOneAndDelete({
      _id: req.params.id,
      clubId: req.clubId,
    });

    if (!session) {
      return res.status(404).json({
        message: "Training session not found",
      });
    }

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});


// ==========================================
// WEEK 2 - MEMBER 3
// ASSIGN COACH TO TRAINING SESSION
// Club Admin only
// ==========================================

router.patch(
  "/:id/coach",
  requireClubRole("Club Admin"),
  async (req, res, next) => {
    try {
      const { coachId } = req.body;

      // Validate identifiers.
      if (
        !mongoose.isObjectIdOrHexString(req.params.id) ||
        !mongoose.isObjectIdOrHexString(coachId)
      ) {
        return res.status(400).json({
          message: "Invalid session or coach ID",
        });
      }

      // Verify the Coach belongs to this club.
      const coachMembership = await ClubMembership.findOne({
        userId: coachId,
        clubId: req.clubId,
        role: "Coach",
        status: "active",
      });

      if (!coachMembership) {
        return res.status(400).json({
          message: "User is not an active Coach in this club",
        });
      }

      // Assign Coach to a session in this club.
      const session = await TrainingSession.findOneAndUpdate(
        {
          _id: req.params.id,
          clubId: req.clubId,
        },
        {
          $set: {
            assignedCoachId: coachId,
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
        }
      );

      if (!session) {
        return res.status(404).json({
          message: "Training session not found",
        });
      }

      res.json({
        message: "Coach assigned successfully",
        session,
      });
    } catch (error) {
      next(error);
    }
  }
);


// WEEK 2: QR TOKEN GENERATION ENDPOINT
router.post("/:id/qr", canManage, async (req, res, next) => {
  try {
    const sessionId = req.params.id;

    if (!mongoose.isValidObjectId(sessionId)) {
      return res.status(400).json({
        message: "Invalid training session ID",
      });
    }

    const session = await TrainingSession.findOne({
      _id: sessionId,
      clubId: req.clubId,
    });

    if (!session) {
      return res.status(404).json({
        message: "Training session not found",
      });
    }

    const membership = await ClubMembership.findOne({
      clubId: req.clubId,
      userId: req.user.id,
      status: "active",
    });

    const isAdmin = membership?.role === "Club Admin";

    const isAssignedCoach =
      membership?.role === "Coach" &&
      String(session.assignedCoachId) === String(req.user.id);

    if (!isAdmin && !isAssignedCoach) {
      return res.status(403).json({
        message: "Only the Club Admin or assigned Coach can generate QR tokens",
      });
    }

    const now = new Date();

    if (now < session.startTime || now > session.endTime) {
      return res.status(409).json({
        message: "Training session is not currently active",
      });
    }

    const qrToken = createAttendanceQrToken({
      clubId: req.clubId,
      sessionId: session._id,
    });

    res.set("Cache-Control", "no-store");

    return res.json({
      message: "QR token generated successfully",
      sessionId: session._id,
      qrToken,
      expiresInSeconds: 120,
    });
  } catch (error) {
    next(error);
  }
});

// WEEK 2: QR ATTENDANCE CHECK-IN
router.post("/attendance/check-in", canView, async (req, res, next) => {
  try {
    const { qrToken } = req.body;

    if (typeof qrToken !== "string" || !qrToken.trim()) {
      return res.status(400).json({
        message: "QR token is required",
      });
    }

    let qrData;

    // Verify the signature and expiration.
    try {
      qrData = verifyAttendanceQrToken(qrToken);
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        return res.status(410).json({
          message: "QR token has expired",
        });
      }

      return res.status(400).json({
        message: "Invalid attendance QR token",
      });
    }

    // The token must belong to the active club.
    if (String(qrData.clubId) !== String(req.clubId)) {
      return res.status(403).json({
        message: "QR token belongs to another club",
      });
    }

    if (!mongoose.isObjectIdOrHexString(qrData.sessionId)) {
      return res.status(400).json({
        message: "Invalid training session in QR token",
      });
    }

    const session = await TrainingSession.findOne({
      _id: qrData.sessionId,
      clubId: req.clubId,
    });

    if (!session) {
      return res.status(404).json({
        message: "Training session not found",
      });
    }

    const now = new Date();

    // Do not allow check-in outside session times.
    if (now < session.startTime || now > session.endTime) {
      return res.status(409).json({
        message: "Training session is not currently active",
      });
    }

    // The authenticated user is the attendee.
    // Never accept userId from the request body.
    const attendance = await Attendance.create({
      clubId: req.clubId,
      sessionId: session._id,
      userId: req.user.id,
      status: "present",
      checkedInAt: now,
      method: "QR",
    });

    res.set("Cache-Control", "no-store");

    return res.status(201).json({
      message: "Attendance recorded successfully",
      attendance,
    });
  } catch (error) {
    // MongoDB unique index prevents duplicate check-ins.
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Attendance already recorded for this session",
      });
    }

    next(error);
  }
});

// WEEK 2: ATTENDANCE HISTORY API

// Members can view their own attendance history.
router.get(
  "/attendance/history",
  canView,
  async (req, res, next) => {
    try {
      const attendance = await Attendance.find({
        clubId: req.clubId,
        userId: req.user.id,
      })
        .populate(
          "sessionId",
          "title location startTime endTime"
        )
        .sort({ createdAt: -1 })
        .limit(100);

      res.json({
        message: "Attendance history retrieved successfully",
        attendance,
      });
    } catch (error) {
      next(error);
    }
  }
);

// Club Admin or assigned Coach can view session attendance.
router.get(
  "/:id/attendance",
  canManage,
  async (req, res, next) => {
    try {
      const sessionId = req.params.id;

      if (!mongoose.isValidObjectId(sessionId)) {
        return res.status(400).json({
          message: "Invalid training session ID",
        });
      }

      const session = await TrainingSession.findOne({
        _id: sessionId,
        clubId: req.clubId,
      });

      if (!session) {
        return res.status(404).json({
          message: "Training session not found",
        });
      }

      const membership = await ClubMembership.findOne({
        clubId: req.clubId,
        userId: req.user.id,
        status: "active",
      });

      const isAdmin = membership?.role === "Club Admin";

      const isAssignedCoach =
        membership?.role === "Coach" &&
        String(session.assignedCoachId) ===
          String(req.user.id);

      if (!isAdmin && !isAssignedCoach) {
        return res.status(403).json({
          message: "Not authorized to view session attendance",
        });
      }

      const attendance = await Attendance.find({
        clubId: req.clubId,
        sessionId: session._id,
      })
        .populate("userId", "name email")
        .sort({ checkedInAt: 1 });

      res.set("Cache-Control", "no-store");

      return res.json({
        session: {
          _id: session._id,
          title: session.title,
        },
        attendance,
      });
    } catch (error) {
      next(error);
    }
  }
);

// WEEK 2: AUTHORIZED ATTENDANCE CORRECTIONS
router.patch(
  "/:id/attendance/:attendanceId/correct",
  canManage,
  async (req, res, next) => {
    try {
      const { id, attendanceId } = req.params;
      const { status, reason } = req.body ?? {};

      const allowedStatuses = [
        "present",
        "absent",
        "late",
        "excused",
      ];

      if (
        !mongoose.isValidObjectId(id) ||
        !mongoose.isValidObjectId(attendanceId)
      ) {
        return res.status(400).json({
          message: "Invalid session or attendance ID",
        });
      }

      if (!allowedStatuses.includes(status)) {
        return res.status(400).json({
          message: "Invalid attendance status",
        });
      }

      if (
        typeof reason !== "string" ||
        !reason.trim() ||
        reason.trim().length > 500
      ) {
        return res.status(400).json({
          message: "A correction reason of 1-500 characters is required",
        });
      }

      const session = await TrainingSession.findOne({
        _id: id,
        clubId: req.clubId,
      });

      if (!session) {
        return res.status(404).json({
          message: "Training session not found",
        });
      }

      const membership = await ClubMembership.findOne({
        clubId: req.clubId,
        userId: req.user.id,
        status: "active",
      });

      const isAdmin = membership?.role === "Club Admin";

      const isAssignedCoach =
        membership?.role === "Coach" &&
        String(session.assignedCoachId) ===
          String(req.user.id);

      if (!isAdmin && !isAssignedCoach) {
        return res.status(403).json({
          message: "Not authorized to correct this attendance",
        });
      }

      const current = await Attendance.findOne({
        _id: attendanceId,
        sessionId: session._id,
        clubId: req.clubId,
      });

      if (!current) {
        return res.status(404).json({
          message: "Attendance record not found",
        });
      }

      if (current.status === status) {
        return res.status(409).json({
          message: "Attendance already has this status",
        });
      }

      // Atomically update the status and append the audit entry.
      // The old-status filter detects concurrent corrections.
      const attendance = await Attendance.findOneAndUpdate(
        {
          _id: current._id,
          sessionId: session._id,
          clubId: req.clubId,
          status: current.status,
        },
        {
          $set: { status },
          $push: {
            corrections: {
              previousStatus: current.status,
              newStatus: status,
              reason: reason.trim(),
              correctedBy: req.user.id,
              correctedAt: new Date(),
            },
          },
        },
        {
          returnDocument: "after",
          runValidators: true,
        }
      );

      if (!attendance) {
        return res.status(409).json({
          message: "Attendance changed during correction. Retry.",
        });
      }

      res.set("Cache-Control", "no-store");

      return res.json({
        message: "Attendance corrected successfully",
        attendance,
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
