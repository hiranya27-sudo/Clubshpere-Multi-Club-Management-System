import express from "express";
import Equipment from "../models/Equipment.js";
import EquipmentAllocation from "../models/EquipmentAllocation.js";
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
    const { name, condition, totalQuantity } = req.body;

    const item = await Equipment.findOne({
      _id: req.params.id,
      clubId: req.clubId,
    });
    if (!item) {
      return res.status(404).json({ message: "Equipment not found" });
    }

    const newTotal = totalQuantity ?? item.totalQuantity;
    if (!Number.isInteger(newTotal) || newTotal < 0) {
      return res.status(400).json({ message: "Quantity must be a whole number of 0 or more" });
    }

    const onLoan = item.totalQuantity - item.availableQuantity;
    if (newTotal < onLoan) {
      return res.status(409).json({
        message: `${onLoan} are on loan, so the total cannot be less than ${onLoan}`,
      });
    }

    const changes = {
      totalQuantity: newTotal,
      availableQuantity: newTotal - onLoan,
    };
    if (name !== undefined) changes.name = name;
    if (condition !== undefined) changes.condition = condition;

    // If someone checked equipment out since we read it, the available
    // quantity no longer matches and nothing is overwritten.
    const updated = await Equipment.findOneAndUpdate(
      {
        _id: item.id,
        clubId: req.clubId,
        totalQuantity: item.totalQuantity,
        $or: [
          { availableQuantity: item.availableQuantity },
          { availableQuantity: { $exists: false } },
        ],
      },
      { $set: changes },
      { returnDocument: "after", runValidators: true }
    );
    if (!updated) {
      return res.status(409).json({ message: "Stock just changed, please try again" });
    }
    res.json({ equipment: updated });
  } catch (error) {
    next(error);
  }
});

// DELETE
router.delete("/:id", canManage, async (req, res, next) => {
  try {
    const onLoan = await EquipmentAllocation.exists({
      equipmentId: req.params.id,
      clubId: req.clubId,
      status: "allocated",
    });
    if (onLoan) {
      return res.status(409).json({ message: "This equipment is on loan. Return it first." });
    }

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
