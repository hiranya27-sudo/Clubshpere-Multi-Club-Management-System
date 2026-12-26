import mongoose from "mongoose";
import { CLUB_ROLE } from "../constants/clubRoles.js";

const clubMembershipSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    clubId: { type: mongoose.Schema.Types.ObjectId, ref: "Club", required: true },
    role: {
      type: String,
      enum: Object.values(CLUB_ROLE),
      default: CLUB_ROLE.MEMBER,
    },
    status: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
    },
    joinedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

clubMembershipSchema.index({ userId: 1, clubId: 1 }, { unique: true });

export default mongoose.model("ClubMembership", clubMembershipSchema);

