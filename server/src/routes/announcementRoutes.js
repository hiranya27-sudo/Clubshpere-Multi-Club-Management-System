import express from "express";
import Announcement from "../models/Announcement.js";
import ClubMembership from "../models/ClubMembership.js";
import { requireAuth, requireClubRole } from "../middleware/auth.js";
import { CLUB_ROLE_GROUP } from "../constants/clubRoles.js";
import { notifyUsers } from "../services/notificationService.js";

const router = express.Router();

// Everyone in the club can read, Club Admins and Coaches can write
const canView = requireClubRole(...CLUB_ROLE_GROUP.VIEW);
const canManage = requireClubRole(...CLUB_ROLE_GROUP.MANAGE_TRAINING_AND_EVENTS);

router.use(requireAuth);

// READ: newest first
router.get("/", canView, async (req, res, next) => {
  try {
    const announcements = await Announcement.find({ clubId: req.clubId })
      .populate("createdBy", "name")
      .sort({ createdAt: -1 });
    res.json({ announcements });
  } catch (error) {
    next(error);
  }
});

// CREATE: save it, then notify every other active member
router.post("/", canManage, async (req, res, next) => {
  try {
    const { title, body } = req.body || {};
    const announcement = await Announcement.create({
      clubId: req.clubId,
      title,
      body,
      createdBy: req.user.id,
    });

    const members = await ClubMembership.find({
      clubId: req.clubId,
      status: "active",
      userId: { $ne: req.user.id },
    }).select("userId");
    await notifyUsers({
      userIds: members.map((member) => member.userId),
      clubId: req.clubId,
      message: `New announcement: ${announcement.title}`,
    });

    res.status(201).json({ announcement });
  } catch (error) {
    next(error);
  }
});

// UPDATE
router.patch("/:id", canManage, async (req, res, next) => {
  try {
    const changes = {};
    for (const field of ["title", "body"]) {
      if (req.body?.[field] !== undefined) changes[field] = req.body[field];
    }

    const announcement = await Announcement.findOneAndUpdate(
      { _id: req.params.id, clubId: req.clubId },
      { $set: changes },
      { returnDocument: "after", runValidators: true }
    );
    if (!announcement) {
      return res.status(404).json({ message: "Announcement not found" });
    }
    res.json({ announcement });
  } catch (error) {
    next(error);
  }
});

// DELETE
router.delete("/:id", canManage, async (req, res, next) => {
  try {
    const announcement = await Announcement.findOneAndDelete({
      _id: req.params.id,
      clubId: req.clubId,
    });
    if (!announcement) {
      return res.status(404).json({ message: "Announcement not found" });
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
