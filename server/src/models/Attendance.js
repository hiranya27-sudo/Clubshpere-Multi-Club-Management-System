
import mongoose from "mongoose";

const attendanceStatuses = [
  "present",
  "absent",
  "late",
  "excused",
];

// Keep a history of attendance corrections.
const correctionSchema = new mongoose.Schema(
  {
    previousStatus: {
      type: String,
      enum: attendanceStatuses,
      required: true,
    },

    newStatus: {
      type: String,
      enum: attendanceStatuses,
      required: true,
    },

    reason: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },

    correctedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    correctedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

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
      enum: attendanceStatuses,
      default: "present",
    },

    checkedInAt: {
      type: Date,
      default: null,
    },

    // How the attendance was recorded.
    method: {
      type: String,
      enum: ["QR", "manual"],
      default: null,
    },

    // Preserve previous changes for auditing.
    corrections: {
      type: [correctionSchema],
      default: [],
    },
  },
  { timestamps: true }
);

// One attendance record per user per session.
attendanceSchema.index(
  { sessionId: 1, userId: 1 },
  { unique: true }
);

// Improve club-specific attendance queries.
attendanceSchema.index({
  clubId: 1,
  userId: 1,
  createdAt: -1,
});

export default mongoose.model(
  "Attendance",
  attendanceSchema
);
