import mongoose from "mongoose";

const memberProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    clubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Club",
      required: true,
    },
    phone: { type: String, trim: true, maxlength: 30 },
    dateOfBirth: { type: Date },
    gender: {
      type: String,
      enum: ["", "Female", "Male", "Non-binary", "Prefer not to say"],
      default: "",
    },
    position: { type: String, trim: true, maxlength: 100 },
    bio: { type: String, trim: true, maxlength: 1000 },
    emergencyContactName: { type: String, trim: true, maxlength: 100 },
    emergencyContactPhone: { type: String, trim: true, maxlength: 30 },
  },
  { timestamps: true }
);

memberProfileSchema.index({ userId: 1, clubId: 1 }, { unique: true });

export default mongoose.model("MemberProfile", memberProfileSchema);
