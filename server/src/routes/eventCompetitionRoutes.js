import express from "express";
import mongoose from "mongoose";
import Event from "../models/Event.js";
import EventFixture from "../models/EventFixture.js";
import EventRegistration from "../models/EventRegistration.js";
import CompetitionResult from "../models/CompetitionResult.js";
import { requireAuth, requireClubRole } from "../middleware/auth.js";

const router = express.Router();

const canView = requireClubRole(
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

function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function validCategory(event, value) {
  if (typeof value !== "string") {
    return null;
  }

  const category = value.trim();
  return event.categories.includes(category) ? category : null;
}

async function hasRegisteredParticipants(
  clubId,
  eventId,
  category,
  participantARegistrationId,
  participantBRegistrationId
) {
  if (
    !mongoose.isValidObjectId(participantARegistrationId) ||
    !mongoose.isValidObjectId(participantBRegistrationId) ||
    participantARegistrationId.toString() ===
      participantBRegistrationId.toString()
  ) {
    return false;
  }

  const count = await EventRegistration.countDocuments({
    _id: {
      $in: [participantARegistrationId, participantBRegistrationId],
    },
    clubId,
    eventId,
    category,
    status: "registered",
  });

  return count === 2;
}

function parseDate(value) {
  if (typeof value !== "string" || !value.trim()) {
    return null;
  }

  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function validScore(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0
  );
}

router.get("/:eventId/fixtures", canView, async (req, res, next) => {
  try {
    const event = await findEvent(req, res);
    if (!event) return;

    const fixtures = await EventFixture.find({
      clubId: req.clubId,
      eventId: event._id,
    })
      .sort({ category: 1, round: 1, fixtureNumber: 1 })
      .populate({
        path: "participantARegistrationId",
        select: "memberId category",
        populate: { path: "memberId", select: "name email" },
      })
      .populate({
        path: "participantBRegistrationId",
        select: "memberId category",
        populate: { path: "memberId", select: "name email" },
      });

    res.json({ fixtures });
  } catch (error) {
    next(error);
  }
});

router.post("/:eventId/fixtures", canManage, async (req, res, next) => {
  try {
    const event = await findEvent(req, res);
    if (!event) return;

    const {
      category: categoryInput,
      round,
      fixtureNumber,
      participantARegistrationId,
      participantBRegistrationId,
      scheduledAt,
    } = req.body || {};

    const category = validCategory(event, categoryInput);
    const scheduledDate = parseDate(scheduledAt);

    if (
      !category ||
      !isPositiveInteger(round) ||
      !isPositiveInteger(fixtureNumber) ||
      !scheduledDate
    ) {
      return res.status(400).json({
        message: "Valid fixture category, numbers, and schedule are required",
      });
    }

    const participantsValid = await hasRegisteredParticipants(
      req.clubId,
      event._id,
      category,
      participantARegistrationId,
      participantBRegistrationId
    );

    if (!participantsValid) {
      return res.status(400).json({
        message:
          "Fixture participants must be different active registrations in this event and category",
      });
    }

    const fixture = await EventFixture.create({
      clubId: req.clubId,
      eventId: event._id,
      category,
      round,
      fixtureNumber,
      participantARegistrationId,
      participantBRegistrationId,
      scheduledAt: scheduledDate,
    });

    res.status(201).json({ fixture });
  } catch (error) {
    next(error);
  }
});

router.patch(
  "/:eventId/fixtures/:fixtureId",
  canManage,
  async (req, res, next) => {
    try {
      const event = await findEvent(req, res);
      if (!event) return;

      if (!mongoose.isValidObjectId(req.params.fixtureId)) {
        return res.status(400).json({ message: "Invalid fixture ID" });
      }

      const fixture = await EventFixture.findOne({
        _id: req.params.fixtureId,
        clubId: req.clubId,
        eventId: event._id,
      });

      if (!fixture) {
        return res.status(404).json({ message: "Fixture not found" });
      }

      const body = req.body || {};
      const category = validCategory(
        event,
        body.category === undefined ? fixture.category : body.category
      );
      const round = body.round === undefined ? fixture.round : body.round;
      const fixtureNumber =
        body.fixtureNumber === undefined
          ? fixture.fixtureNumber
          : body.fixtureNumber;
      const participantARegistrationId =
        body.participantARegistrationId === undefined
          ? fixture.participantARegistrationId.toString()
          : body.participantARegistrationId;
      const participantBRegistrationId =
        body.participantBRegistrationId === undefined
          ? fixture.participantBRegistrationId.toString()
          : body.participantBRegistrationId;
      const scheduledAt =
        body.scheduledAt === undefined
          ? fixture.scheduledAt
          : parseDate(body.scheduledAt);
      const status =
        body.status === undefined ? fixture.status : body.status;

      if (
        !category ||
        !isPositiveInteger(round) ||
        !isPositiveInteger(fixtureNumber) ||
        !scheduledAt ||
        !["scheduled", "completed", "cancelled"].includes(status)
      ) {
        return res.status(400).json({ message: "Invalid fixture details" });
      }

      const participantsValid = await hasRegisteredParticipants(
        req.clubId,
        event._id,
        category,
        participantARegistrationId,
        participantBRegistrationId
      );

      if (!participantsValid) {
        return res.status(400).json({
          message:
            "Fixture participants must be different active registrations in this event and category",
        });
      }

      fixture.category = category;
      fixture.round = round;
      fixture.fixtureNumber = fixtureNumber;
      fixture.participantARegistrationId = participantARegistrationId;
      fixture.participantBRegistrationId = participantBRegistrationId;
      fixture.scheduledAt = scheduledAt;
      fixture.status = status;

      await fixture.save();
      res.json({ fixture });
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  "/:eventId/fixtures/:fixtureId",
  canManage,
  async (req, res, next) => {
    try {
      const event = await findEvent(req, res);
      if (!event) return;

      if (!mongoose.isValidObjectId(req.params.fixtureId)) {
        return res.status(400).json({ message: "Invalid fixture ID" });
      }

      const fixture = await EventFixture.findOneAndDelete({
        _id: req.params.fixtureId,
        clubId: req.clubId,
        eventId: event._id,
      });

      if (!fixture) {
        return res.status(404).json({ message: "Fixture not found" });
      }

      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
);

router.get("/:eventId/results", canView, async (req, res, next) => {
  try {
    const event = await findEvent(req, res);
    if (!event) return;

    const results = await CompetitionResult.find({
      clubId: req.clubId,
      eventId: event._id,
    })
      .sort({ category: 1, placement: 1 })
      .populate({
        path: "registrationId",
        select: "memberId category",
        populate: { path: "memberId", select: "name email" },
      })
      .populate("recordedBy", "name");

    res.json({ results });
  } catch (error) {
    next(error);
  }
});

router.post("/:eventId/results", canManage, async (req, res, next) => {
  try {
    const event = await findEvent(req, res);
    if (!event) return;

    const { registrationId, placement, score, notes } = req.body || {};

    if (
      !mongoose.isValidObjectId(registrationId) ||
      !isPositiveInteger(placement) ||
      (score !== undefined && !validScore(score)) ||
      (notes !== undefined && typeof notes !== "string")
    ) {
      return res.status(400).json({ message: "Invalid competition result" });
    }

    const registration = await EventRegistration.findOne({
      _id: registrationId,
      clubId: req.clubId,
      eventId: event._id,
      status: "registered",
    });

    if (!registration) {
      return res.status(400).json({
        message: "Result must belong to an active registration in this event",
      });
    }

    const result = await CompetitionResult.create({
      clubId: req.clubId,
      eventId: event._id,
      registrationId: registration._id,
      category: registration.category,
      placement,
      score,
      notes,
      recordedBy: req.user.id,
    });

    res.status(201).json({ result });
  } catch (error) {
    next(error);
  }
});

router.patch(
  "/:eventId/results/:resultId",
  canManage,
  async (req, res, next) => {
    try {
      const event = await findEvent(req, res);
      if (!event) return;

      if (!mongoose.isValidObjectId(req.params.resultId)) {
        return res.status(400).json({ message: "Invalid result ID" });
      }

      const result = await CompetitionResult.findOne({
        _id: req.params.resultId,
        clubId: req.clubId,
        eventId: event._id,
      });

      if (!result) {
        return res.status(404).json({ message: "Competition result not found" });
      }

      const { placement, score, notes } = req.body || {};

      if (
        (placement !== undefined && !isPositiveInteger(placement)) ||
        (score !== undefined && !validScore(score)) ||
        (notes !== undefined && typeof notes !== "string")
      ) {
        return res.status(400).json({ message: "Invalid competition result" });
      }

      if (placement !== undefined) result.placement = placement;
      if (score !== undefined) result.score = score;
      if (notes !== undefined) result.notes = notes;

      await result.save();
      res.json({ result });
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  "/:eventId/results/:resultId",
  canManage,
  async (req, res, next) => {
    try {
      const event = await findEvent(req, res);
      if (!event) return;

      if (!mongoose.isValidObjectId(req.params.resultId)) {
        return res.status(400).json({ message: "Invalid result ID" });
      }

      const result = await CompetitionResult.findOneAndDelete({
        _id: req.params.resultId,
        clubId: req.clubId,
        eventId: event._id,
      });

      if (!result) {
        return res.status(404).json({ message: "Competition result not found" });
      }

      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
);

export default router;