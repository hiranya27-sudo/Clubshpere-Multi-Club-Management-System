import express from "express";
import Equipment from "../models/Equipment.js";
import { requireAuth, requireClubRole } from "../middleware/auth.js";
import { CLUB_ROLE_GROUP } from "../constants/clubRoles.js";

const router = express.Router();

// Everyone in the club can view equipment, only these roles can change it.
const canView = requireClubRole(...CLUB_ROLE_GROUP.VIEW);
const canManage = requireClubRole(...CLUB_ROLE_GROUP.MANAGE_EQUIPMENT);

router.use(requireAuth);

// READ: list the active club's equipment
router.get("/", canView, async (req, res, next) => {
  try {
    const equipment = await Equipment.find({ clubId: req.clubId }).sort({ name: 1 });
    res.json({ equipment });
  } catch (error) {
    next(error);
  }
});

// CREATE
router.post("/", canManage, async (req, res, next) => {
  try {
    const { name, totalQuantity, condition } = req.body;
    const item = await Equipment.create({
      clubId: req.clubId,
      name,
      totalQuantity,
      condition,
    });
    res.status(201).json({ equipment: item });
  } catch (error) {
    next(error);
  }
});

// UPDATE: matching on clubId stops one club editing another club's items
router.patch("/:id", canManage, async (req, res, next) => {
  try {
    const changes = {};
    for (const field of ["name", "totalQuantity", "condition"]) {
      if (req.body[field] !== undefined) changes[field] = req.body[field];
    }

    const item = await Equipment.findOneAndUpdate(
      { _id: req.params.id, clubId: req.clubId },
      { $set: changes },
      { returnDocument: "after", runValidators: true }
    );
    if (!item) {
      return res.status(404).json({ message: "Equipment not found" });
    }
    res.json({ equipment: item });
  } catch (error) {
    next(error);
  }
});

// DELETE
router.delete("/:id", canManage, async (req, res, next) => {
  try {
    const item = await Equipment.findOneAndDelete({
      _id: req.params.id,
      clubId: req.clubId,
    });
    if (!item) {
      return res.status(404).json({ message: "Equipment not found" });
    }
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

export default router;
