import mongoose from "mongoose";

const competitionResultSchema = new mongoose.Schema(
  {
    clubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Club",
      required: true,
    },
    eventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Event",
      required: true,
    },
    registrationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EventRegistration",
      required: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    placement: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Placement must be a whole number",
      },
    },
    score: {
      type: Number,
      min: 0,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

competitionResultSchema.index(
  { eventId: 1, registrationId: 1 },
  { unique: true }
);
competitionResultSchema.index({
  clubId: 1,
  eventId: 1,
  category: 1,
  placement: 1,
});

export default mongoose.model(
  "CompetitionResult",
  competitionResultSchema
);