import mongoose from "mongoose";

const allocationSchema = new mongoose.Schema({
  clubId: { type: mongoose.Schema.Types.ObjectId, ref: "Club", required: true },
  equipmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Equipment", required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  allocatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  quantity: { type: Number, required: true, min: 1 },
  dueDate: { type: Date, required: true },
  status: { type: String, enum: ["allocated", "returned"], default: "allocated" },
  returnedAt: { type: Date, default: null },
  damagedQuantity: { type: Number, min: 0, default: 0 },
  lostQuantity: { type: Number, min: 0, default: 0 },
}, { timestamps: true });

allocationSchema.index({ clubId: 1, status: 1 });

export default mongoose.model("EquipmentAllocation", allocationSchema);
