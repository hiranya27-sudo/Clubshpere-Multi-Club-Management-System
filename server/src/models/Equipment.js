import mongoose from "mongoose";

const equipmentSchema = new mongoose.Schema({
  clubId: { type: mongoose.Schema.Types.ObjectId, ref: "Club", required: true },
  name: { type: String, required: true, trim: true },
  totalQuantity: { type: Number, required: true, min: 0 },
  condition: { type: String, enum: ["good", "fair", "damaged"], default: "good" },
}, { timestamps: true });

export default mongoose.model("Equipment", equipmentSchema);
