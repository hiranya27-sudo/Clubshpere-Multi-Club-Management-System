import express from "express";
import Club from "../models/Club.js";
import ClubMembership from "../models/ClubMembership.js";
import { requireAuth, requireClubRole } from "../middleware/auth.js";
import { CLUB_ROLE, CLUB_ROLE_GROUP } from "../constants/clubRoles.js";

const router = express.Router();

router.use(requireAuth);

router.get("/", async (req, res, next) => {
  try {
    const memberships = await ClubMembership.find({
      userId: req.user.id,
      status: "active",
    }).select("clubId role");

    const clubIds = memberships.map((membership) => membership.clubId);
    const clubs = await Club.find({ _id: { $in: clubIds }, isActive: true });

    res.json({
      clubs: clubs.map((club) => {
        const membership = memberships.find(
          (item) => item.clubId.toString() === club.id
        );
        return { ...club.toObject(), membershipRole: membership?.role };
      }),
    });
  } catch (error) {
    next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const { name, sport, description } = req.body;
    if (!name?.trim() || !sport?.trim()) {
      return res.status(400).json({ message: "Name and sport are required" });
    }

    const club = await Club.create({
      name: name.trim(),
      sport: sport.trim(),
      description,
    });

    try {
      await ClubMembership.create({
        userId: req.user.id,
        clubId: club.id,
        role: CLUB_ROLE.ADMIN,
        status: "active",
      });
    } catch (error) {
      await Club.findByIdAndDelete(club.id);
      throw error;
    }

    res.status(201).json({ club });
  } catch (error) {
    next(error);
  }
});

router.get(
  "/:clubId",
  requireClubRole(...CLUB_ROLE_GROUP.VIEW),
  async (req, res, next) => {
    try {
      const club = await Club.findById(req.clubId);
      if (!club) {
        return res.status(404).json({ message: "Club not found" });
      }
      res.json({ club });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  "/:clubId",
  requireClubRole(...CLUB_ROLE_GROUP.MANAGE_CLUB),
  async (req, res, next) => {
    try {
      const club = await Club.findByIdAndUpdate(
        req.clubId,
        {
          $set: {
            ...(req.body.name && { name: req.body.name.trim() }),
            ...(req.body.sport && { sport: req.body.sport.trim() }),
            ...(req.body.description !== undefined && {
              description: req.body.description,
            }),
          },
        },
        { returnDocument: "after", runValidators: true }
      );
      if (!club) {
        return res.status(404).json({ message: "Club not found" });
      }
      res.json({ club });
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  "/:clubId",
  requireClubRole(...CLUB_ROLE_GROUP.MANAGE_CLUB),
  async (req, res, next) => {
    try {
      const club = await Club.findByIdAndUpdate(
        req.clubId,
        { isActive: false },
        { returnDocument: "after" }
      );
      if (!club) {
        return res.status(404).json({ message: "Club not found" });
      }
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
);

export default router;

