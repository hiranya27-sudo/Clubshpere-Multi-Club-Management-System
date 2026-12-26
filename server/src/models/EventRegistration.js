import mongoose from "mongoose";

const eventRegistrationSchema = new mongoose.Schema(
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
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: ["registered", "cancelled"],
      default: "registered",
    },
    registeredAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

eventRegistrationSchema.index(
  { eventId: 1, userId: 1 },
  { unique: true }
);
eventRegistrationSchema.index({ clubId: 1, eventId: 1 });

export default mongoose.model(
  "EventRegistration",
  eventRegistrationSchema
);