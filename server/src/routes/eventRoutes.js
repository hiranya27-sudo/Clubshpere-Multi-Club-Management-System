import express from "express";
import mongoose from "mongoose";
import Event from "../models/Event.js";
import { requireAuth, requireClubRole } from "../middleware/auth.js";
import { CLUB_ROLE_GROUP } from "../constants/clubRoles.js";

const router = express.Router();

const canView = requireClubRole(...CLUB_ROLE_GROUP.VIEW);
const canManage = requireClubRole(...CLUB_ROLE_GROUP.MANAGE_TRAINING_AND_EVENTS);

function parseDate(value) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

router.use(requireAuth);

router.post("/", canManage, async (req, res, next) => {
  try {
    const { title, description, location, startTime, endTime } =
      req.body || {};

    const start = parseDate(startTime);
    const end = parseDate(endTime);

    if (
      typeof title !== "string" ||
      !title.trim() ||
      (description !== undefined && typeof description !== "string") ||
      typeof location !== "string" ||
      !location.trim() ||
      !start ||
      !end ||
      end <= start
    ) {
      return res.status(400).json({
        message: "Valid event details and times are required",
      });
    }

    const event = await Event.create({
      clubId: req.clubId,
      title: title.trim(),
      description,
      location: location.trim(),
      startTime: start,
      endTime: end,
      createdBy: req.user.id,
    });

    res.status(201).json({ event });
  } catch (error) {
    next(error);
  }
});

router.get("/", canView, async (req, res, next) => {
  try {
    const events = await Event.find({ clubId: req.clubId })
      .sort({ startTime: 1 });

    res.json({ events });
  } catch (error) {
    next(error);
  }
});

router.get("/:id", canView, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid event ID" });
    }

    const event = await Event.findOne({
      _id: req.params.id,
      clubId: req.clubId,
    });

    if (!event) {
      return res.status(404).json({ message: "Event not found" });
    }

    res.json({ event });
  } catch (error) {
    next(error);
  }
});

router.patch("/:id", canManage, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid event ID" });
    }

    const event = await Event.findOne({
      _id: req.params.id,
      clubId: req.clubId,
    });

    if (!event) {
      return res.status(404).json({ message: "Event not found" });
    }

    const { title, description, location, startTime, endTime } =
      req.body || {};

    if (
      (title !== undefined &&
        (typeof title !== "string" || !title.trim())) ||
      (description !== undefined && typeof description !== "string") ||
      (location !== undefined &&
        (typeof location !== "string" || !location.trim()))
    ) {
      return res.status(400).json({ message: "Invalid event details" });
    }

    const start =
      startTime === undefined ? event.startTime : parseDate(startTime);
    const end =
      endTime === undefined ? event.endTime : parseDate(endTime);

    if (!start || !end || end <= start) {
      return res.status(400).json({
        message: "End time must be after start time",
      });
    }

    if (title !== undefined) event.title = title.trim();
    if (description !== undefined) event.description = description;
    if (location !== undefined) event.location = location.trim();
    if (startTime !== undefined) event.startTime = start;
    if (endTime !== undefined) event.endTime = end;

    await event.save();
    res.json({ event });
  } catch (error) {
    next(error);
  }
});

router.delete("/:id", canManage, async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: "Invalid event ID" });
    }

    const event = await Event.findOneAndDelete({
      _id: req.params.id,
      clubId: req.clubId,
    });

    if (!event) {
      return res.status(404).json({ message: "Event not found" });
    }

    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;