import mongoose from "mongoose";

const allocationSchema = new mongoose.Schema({
  clubId: { type: mongoose.Schema.Types.ObjectId, ref: "Club", required: true },
  equipmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Equipment", required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  quantity: { type: Number, required: true, min: 1 },
  dueDate: { type: Date, required: true },
  returnedAt: { type: Date, default: null },
}, { timestamps: true });

export default mongoose.model("EquipmentAllocation", allocationSchema);
