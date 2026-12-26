
import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema(
  {
    clubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Club",
      required: true,
    },

    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TrainingSession",
      required: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    status: {
      type: String,
      enum: ["present", "absent", "late", "excused"],
      default: "present",
    },

    checkedInAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

// Prevent duplicate attendance records
attendanceSchema.index(
  { sessionId: 1, userId: 1 },
  { unique: true }
);

export default mongoose.model(
  "Attendance",
  attendanceSchema
);
