import express from "express";
import Club from "../models/Club.js";
import ClubMembership from "../models/ClubMembership.js";
import MemberProfile from "../models/MemberProfile.js";
import MembershipApplication from "../models/MembershipApplication.js";
import { requireAuth, requireClubRole } from "../middleware/auth.js";
import { CLUB_ROLE, CLUB_ROLE_GROUP } from "../constants/clubRoles.js";

const router = express.Router();

router.use(requireAuth);

router.get("/discover", async (req, res, next) => {
  try {
    const [clubs, memberships, applications] = await Promise.all([
      Club.find({ isActive: true }).sort({ name: 1 }),
      ClubMembership.find({
        userId: req.user.id,
        status: "active",
      }).select("clubId role"),
      MembershipApplication.find({ userId: req.user.id })
        .select("clubId status")
        .sort({ createdAt: -1 }),
    ]);

    res.json({
      clubs: clubs.map((club) => {
        const membership = memberships.find(
          (item) => item.clubId.toString() === club.id
        );
        const application = applications.find(
          (item) => item.clubId.toString() === club.id
        );
        return {
          ...club.toObject(),
          membershipRole: membership?.role,
          applicationStatus: application?.status,
        };
      }),
    });
  } catch (error) {
    next(error);
  }
});

router.get(
  "/:clubId/member-profile",
  requireClubRole(...CLUB_ROLE_GROUP.VIEW),
  async (req, res, next) => {
    try {
      const profile = await MemberProfile.findOne({
        userId: req.user.id,
        clubId: req.clubId,
      });
      res.json({ profile });
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  "/:clubId/member-profile",
  requireClubRole(...CLUB_ROLE_GROUP.VIEW),
  async (req, res, next) => {
    try {
      const profile = await MemberProfile.findOneAndUpdate(
        { userId: req.user.id, clubId: req.clubId },
        {
          $set: {
            phone: req.body.phone?.trim() || "",
            dateOfBirth: req.body.dateOfBirth || undefined,
            gender: req.body.gender || "",
            position: req.body.position?.trim() || "",
            bio: req.body.bio?.trim() || "",
            emergencyContactName:
              req.body.emergencyContactName?.trim() || "",
            emergencyContactPhone:
              req.body.emergencyContactPhone?.trim() || "",
          },
        },
        {
          returnDocument: "after",
          upsert: true,
          runValidators: true,
          setDefaultsOnInsert: true,
        }
      );
      res.status(201).json({ profile });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  "/:clubId/member-profile",
  requireClubRole(...CLUB_ROLE_GROUP.VIEW),
  async (req, res, next) => {
    try {
      const allowedFields = [
        "phone",
        "dateOfBirth",
        "gender",
        "position",
        "bio",
        "emergencyContactName",
        "emergencyContactPhone",
      ];
      const update = {};
      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          update[field] =
            typeof req.body[field] === "string"
              ? req.body[field].trim()
              : req.body[field];
        }
      }

      const profile = await MemberProfile.findOneAndUpdate(
        { userId: req.user.id, clubId: req.clubId },
        { $set: update },
        { returnDocument: "after", runValidators: true }
      );
      if (!profile) {
        return res.status(404).json({ message: "Member profile not found" });
      }
      res.json({ profile });
    } catch (error) {
      next(error);
    }
  }
);

router.delete(
  "/:clubId/member-profile",
  requireClubRole(...CLUB_ROLE_GROUP.VIEW),
  async (req, res, next) => {
    try {
      const profile = await MemberProfile.findOneAndDelete({
        userId: req.user.id,
        clubId: req.clubId,
      });
      if (!profile) {
        return res.status(404).json({ message: "Member profile not found" });
      }
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
);

router.post("/:clubId/membership-applications", async (req, res, next) => {
  try {
    const club = await Club.findOne({
      _id: req.params.clubId,
      isActive: true,
    });
    if (!club) {
      return res.status(404).json({ message: "Club not found" });
    }

    const existingMembership = await ClubMembership.findOne({
      userId: req.user.id,
      clubId: club.id,
      status: "active",
    });
    if (existingMembership) {
      return res.status(409).json({
        message: "You are already an active member of this club",
      });
    }

    const application = await MembershipApplication.create({
      userId: req.user.id,
      clubId: club.id,
      note: req.body.note?.trim() || "",
    });
    res.status(201).json({ application });
  } catch (error) {
    next(error);
  }
});

router.get("/:clubId/membership-applications/mine", async (req, res, next) => {
  try {
    const application = await MembershipApplication.findOne({
      userId: req.user.id,
      clubId: req.params.clubId,
    }).sort({ createdAt: -1 });
    res.json({ application });
  } catch (error) {
    next(error);
  }
});

router.get(
  "/:clubId/membership-applications",
  requireClubRole(...CLUB_ROLE_GROUP.MANAGE_MEMBERSHIPS),
  async (req, res, next) => {
    try {
      const applications = await MembershipApplication.find({
        clubId: req.clubId,
      })
        .populate("userId", "name email")
        .populate("reviewedBy", "name email")
        .sort({ createdAt: -1 });
      res.json({ applications });
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  "/:clubId/membership-applications/:applicationId/review",
  requireClubRole(...CLUB_ROLE_GROUP.MANAGE_MEMBERSHIPS),
  async (req, res, next) => {
    try {
      const status = req.body.status;
      if (!["approved", "rejected"].includes(status)) {
        return res.status(400).json({
          message: "Status must be approved or rejected",
        });
      }

      const application = await MembershipApplication.findOne({
        _id: req.params.applicationId,
        clubId: req.clubId,
        status: "pending",
      });
      if (!application) {
        return res.status(404).json({
          message: "Pending membership application not found",
        });
      }

      application.status = status;
      application.reviewedBy = req.user.id;
      application.reviewNote = req.body.reviewNote?.trim() || "";
      application.reviewedAt = new Date();
      await application.save();

      if (status === "approved") {
        await ClubMembership.findOneAndUpdate(
          { userId: application.userId, clubId: application.clubId },
          {
            $set: {
              role: CLUB_ROLE.MEMBER,
              status: "active",
              joinedAt: new Date(),
            },
          },
          { upsert: true, returnDocument: "after", runValidators: true }
        );
      }

      res.json({ application });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
