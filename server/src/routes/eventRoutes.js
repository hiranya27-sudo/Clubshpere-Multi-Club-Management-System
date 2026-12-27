import express from "express";
import mongoose from "mongoose";
import Event from "../models/Event.js";
import EventRegistration from "../models/EventRegistration.js";
import { requireAuth, requireClubRole } from "../middleware/auth.js";
import { CLUB_ROLE_GROUP } from "../constants/clubRoles.js";
import EventFixture from "../models/EventFixture.js";
import CompetitionResult from "../models/CompetitionResult.js";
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

function normalizeCategories(value) {
  if (!Array.isArray(value)) {
    return null;
  }

  const categories = [];

  for (const category of value) {
    if (typeof category !== "string") {
      return null;
    }

    const trimmed = category.trim();
    if (!trimmed || trimmed.length > 80) {
      return null;
    }

    categories.push(trimmed);
  }

  const normalized = categories.map((category) => category.toLowerCase());
  return new Set(normalized).size === categories.length ? categories : null;
}

router.use(requireAuth);

router.post("/", canManage, async (req, res, next) => {
  try {
    const { title, description, location, startTime, endTime } =
      req.body || {};
    const categories =
      req.body?.categories === undefined
        ? []
        : normalizeCategories(req.body.categories);

    if (categories === null) {
      return res.status(400).json({ message: "Invalid event categories" });
    }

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
      categories,
    });

    res.status(201).json({ event });
  } catch (error) {
    next(error);
  }
});

router.get("/", canView, async (req, res, next) => {
  try {
    const events = await Event.find({ clubId: req.clubId }).sort({
      startTime: 1,
    });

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
    const categories =
      req.body?.categories === undefined
        ? undefined
        : normalizeCategories(req.body.categories);

    if (categories === null) {
      return res.status(400).json({ message: "Invalid event categories" });
    }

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

    if (categories !== undefined) {
      const currentCategories = event.categories || [];
      const categoriesChanged =
        currentCategories.length !== categories.length ||
        currentCategories.some(
          (category, index) => category !== categories[index]
        );

      if (categoriesChanged) {
        const hasRegistrations = await EventRegistration.exists({
          clubId: req.clubId,
          eventId: event._id,
        });

        if (hasRegistrations) {
          return res.status(409).json({
            message: "Categories cannot change after registrations are created",
          });
        }

        event.categories = categories;
      }
    }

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
      const eventRecords = {
      clubId: req.clubId,
      eventId: req.params.id,
    };

    const [hasRegistrations, hasFixtures, hasResults] = await Promise.all([
      EventRegistration.exists(eventRecords),
      EventFixture.exists(eventRecords),
      CompetitionResult.exists(eventRecords),
    ]);

    if (hasRegistrations || hasFixtures || hasResults) {
      return res.status(409).json({
        message: "Remove event registrations, fixtures, and results first",
      });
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