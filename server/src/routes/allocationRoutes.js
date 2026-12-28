import express from "express";
import ClubMembership from "../models/ClubMembership.js";
import Equipment from "../models/Equipment.js";
import EquipmentAllocation from "../models/EquipmentAllocation.js";
import { requireAuth, requireClubRole } from "../middleware/auth.js";
import { CLUB_ROLE_GROUP } from "../constants/clubRoles.js";
import { notifyUsers } from "../services/notificationService.js";

const router = express.Router();

const canView = requireClubRole(...CLUB_ROLE_GROUP.VIEW);
const canManage = requireClubRole(...CLUB_ROLE_GROUP.MANAGE_EQUIPMENT);

const DAY = 24 * 60 * 60 * 1000;

router.use(requireAuth);

// Active members of the club, for the "who is borrowing" list
router.get("/borrowers", canManage, async (req, res, next) => {
  try {
    const memberships = await ClubMembership.find({
      clubId: req.clubId,
      status: "active",
    }).populate("userId", "name");

    const borrowers = memberships
      .filter((membership) => membership.userId)
      .map((membership) => ({
        _id: membership.userId.id,
        name: membership.userId.name,
      }));
    res.json({ borrowers });
  } catch (error) {
    next(error);
  }
});

// Managers see every allocation in the club, other members see their own
router.get("/", canView, async (req, res, next) => {
  try {
    const filter = { clubId: req.clubId };
    if (!CLUB_ROLE_GROUP.MANAGE_EQUIPMENT.includes(req.membership.role)) {
      filter.userId = req.user.id;
    }

    const allocations = await EquipmentAllocation.find(filter)
      .populate("equipmentId", "name")
      .populate("userId", "name")
      .sort({ createdAt: -1 });
    res.json({ allocations });
  } catch (error) {
    next(error);
  }
});

// CHECK OUT
router.post("/", canManage, async (req, res, next) => {
  try {
    const { equipmentId, userId, quantity, dueDate } = req.body || {};

    // Without this check, a quantity of -5 would add 5 to the stock.
    if (!Number.isInteger(quantity) || quantity < 1) {
      return res.status(400).json({ message: "Quantity must be a whole number of 1 or more" });
    }

    // One day of slack, because the user's date can differ from the server's.
    const due = new Date(dueDate);
    if (!dueDate || !Number.isFinite(due.getTime()) || due.getTime() < Date.now() - DAY) {
      return res.status(400).json({ message: "Due date must be today or later" });
    }

    const borrower = await ClubMembership.findOne({
      userId: String(userId),
      clubId: req.clubId,
      status: "active",
    });
    if (!borrower) {
      return res.status(400).json({ message: "Borrower must be an active member of this club" });
    }

    const item = await Equipment.findOne({ _id: String(equipmentId), clubId: req.clubId });
    if (!item) {
      return res.status(404).json({ message: "Equipment not found" });
    }

    // Items saved in week 1 have no availableQuantity in the database yet.
    await Equipment.updateOne(
      { _id: item.id, availableQuantity: { $exists: false } },
      { $set: { availableQuantity: item.totalQuantity } }
    );

    // Check and subtract in one database step, so two people checking out
    // the last ball at the same moment cannot both get it.
    const updated = await Equipment.findOneAndUpdate(
      { _id: item.id, clubId: req.clubId, availableQuantity: { $gte: quantity } },
      { $inc: { availableQuantity: -quantity } },
      { returnDocument: "after" }
    );
    if (!updated) {
      return res.status(409).json({ message: "Not enough stock available" });
    }

    try {
      const allocation = await EquipmentAllocation.create({
        clubId: req.clubId,
        equipmentId: item.id,
        userId: borrower.userId,
        allocatedBy: req.user.id,
        quantity,
        dueDate: due,
      });
      await notifyUsers({
        userIds: [borrower.userId],
        clubId: req.clubId,
        message: `You borrowed ${quantity} × ${item.name}, due ${due.toISOString().slice(0, 10)}`,
      });
      res.status(201).json({
        allocation,
        availableQuantity: updated.availableQuantity,
      });
    } catch (error) {
      // The record was not saved, so put the stock back.
      await Equipment.updateOne(
        { _id: item.id },
        { $inc: { availableQuantity: quantity } }
      );
      throw error;
    }
  } catch (error) {
    next(error);
  }
});

// RETURN: good items go back into stock, damaged and lost ones leave the total
router.patch("/:id/return", canManage, async (req, res, next) => {
  try {
    const { damagedQuantity = 0, lostQuantity = 0 } = req.body || {};
    const written = [damagedQuantity, lostQuantity];
    if (!written.every((value) => Number.isInteger(value) && value >= 0)) {
      return res.status(400).json({ message: "Damaged and lost must be whole numbers of 0 or more" });
    }

    const open = { _id: req.params.id, clubId: req.clubId, status: "allocated" };
    const current = await EquipmentAllocation.findOne(open);
    if (!current) {
      return res.status(404).json({ message: "Open allocation not found" });
    }

    const writtenOff = damagedQuantity + lostQuantity;
    if (writtenOff > current.quantity) {
      return res.status(400).json({
        message: "Damaged and lost cannot be more than the quantity given out",
      });
    }

    // Matching on status "allocated" stops the same return counting twice.
    const allocation = await EquipmentAllocation.findOneAndUpdate(
      open,
      {
        $set: {
          status: "returned",
          returnedAt: new Date(),
          damagedQuantity,
          lostQuantity,
        },
      },
      { returnDocument: "after" }
    );
    if (!allocation) {
      return res.status(409).json({ message: "This allocation was already returned" });
    }

    const item = await Equipment.findOneAndUpdate(
      { _id: allocation.equipmentId, clubId: req.clubId },
      {
        $inc: {
          availableQuantity: allocation.quantity - writtenOff,
          totalQuantity: -writtenOff,
        },
      },
      { returnDocument: "after" }
    );
    await notifyUsers({
      userIds: [allocation.userId],
      clubId: req.clubId,
      message: `Your return of ${allocation.quantity} × ${item?.name ?? "equipment"} was recorded`,
    });
    res.json({ allocation });
  } catch (error) {
    next(error);
  }
});

export default router;
