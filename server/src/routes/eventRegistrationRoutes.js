import express from "express";
import mongoose from "mongoose";
import Event from "../models/Event.js";
import EventRegistration from "../models/EventRegistration.js";
import { requireAuth, requireClubRole } from "../middleware/auth.js";
import EventFixture from "../models/EventFixture.js";

const router = express.Router();

const canRegister = requireClubRole(
  "Club Admin",
  "Coach",
  "Equipment Manager",
  "Member"
);
const canManage = requireClubRole("Club Admin", "Coach");

router.use(requireAuth);

async function findEvent(req, res) {
  if (!mongoose.isValidObjectId(req.params.eventId)) {
    res.status(400).json({ message: "Invalid event ID" });
    return null;
  }

  const event = await Event.findOne({
    _id: req.params.eventId,
    clubId: req.clubId,
  });

  if (!event) {
    res.status(404).json({ message: "Event not found" });
    return null;
  }

  return event;
}

router.post("/:eventId/registrations", canRegister, async (req, res, next) => {
  try {
    const event = await findEvent(req, res);
    if (!event) return;

    if (event.startTime <= new Date()) {
      return res.status(400).json({
        message: "Registration for this event is closed",
      });
    }

    const category =
      typeof req.body?.category === "string"
        ? req.body.category.trim()
        : "";

    if (!category || !event.categories.includes(category)) {
      return res.status(400).json({
        message: "Select a valid event category",
      });
    }

    let registration = await EventRegistration.findOne({
      clubId: req.clubId,
      eventId: event._id,
      memberId: req.user.id,
    });

    if (registration?.status === "registered") {
      return res.status(409).json({
        message: "Already registered for this event",
      });
    }

    if (registration) {
      registration.category = category;
      registration.status = "registered";
      registration.registeredAt = new Date();
      registration.cancelledAt = undefined;
      await registration.save();

      return res.json({ registration });
    }

    registration = await EventRegistration.create({
      clubId: req.clubId,
      eventId: event._id,
      memberId: req.user.id,
      category,
    });

    res.status(201).json({ registration });
  } catch (error) {
    next(error);
  }
});

router.get(
  "/:eventId/registrations/mine",
  canRegister,
  async (req, res, next) => {
    try {
      const event = await findEvent(req, res);
      if (!event) return;

      const registration = await EventRegistration.findOne({
        clubId: req.clubId,
        eventId: event._id,
        memberId: req.user.id,
      });

      res.json({ registration });
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  "/:eventId/registrations",
  canManage,
  async (req, res, next) => {
    try {
      const event = await findEvent(req, res);
      if (!event) return;

      const registrations = await EventRegistration.find({
        clubId: req.clubId,
        eventId: event._id,
        status: "registered",
      })
        .populate("memberId", "name email")
        .sort({ registeredAt: 1 });

      res.json({ registrations });
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  "/:eventId/registrations/mine",
  canRegister,
  async (req, res, next) => {
    try {
      const event = await findEvent(req, res);
      if (!event) return;

      if (event.startTime <= new Date()) {
        return res.status(400).json({
          message: "Registration can no longer be cancelled",
        });
      }

      const registration = await EventRegistration.findOne({
        clubId: req.clubId,
        eventId: event._id,
        memberId: req.user.id,
        status: "registered",
      });

      if (!registration) {
        return res.status(404).json({
          message: "Active event registration not found",
        });
      }
      
      const activeFixture = await EventFixture.exists({
        clubId: req.clubId,
        eventId: event._id,
        status: { $ne: "cancelled" },
        $or: [
            { participantARegistrationId: registration._id },
            { participantBRegistrationId: registration._id },
          ],
        });

        if (activeFixture) {
        return res.status(409).json({
            message: "Remove or cancel the fixture before cancelling this registration",
        });
    }

      registration.status = "cancelled";
      registration.cancelledAt = new Date();
      await registration.save();

      res.json({ registration });
    } catch (error) {
      next(error);
    }
  }
);

export default router;