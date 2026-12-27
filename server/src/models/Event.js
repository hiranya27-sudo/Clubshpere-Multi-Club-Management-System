import mongoose from "mongoose";

const eventSchema = new mongoose.Schema(
  {
    clubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Club",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    categories: {
        type: [
            {
            type: String,
            trim: true,
            minlength: 1,
            maxlength: 80,
            },
        ],
        default: [],
        validate: {
            validator(categories) {
            return (
                Array.isArray(categories) &&
                categories.every((category) => typeof category === "string") &&
                new Set(categories.map((category) => category.toLowerCase())).size ===
                categories.length
                );
            },
            message: "Event categories must be unique",
        },
    },
    location: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    startTime: {
      type: Date,
      required: true,
    },
    endTime: {
      type: Date,
      required: true,
      validate: {
        validator: function (value) {
          return this.startTime && value > this.startTime;
        },
        message: "End time must be after start time",
      },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

eventSchema.index({ clubId: 1, startTime: 1 });

export default mongoose.model("Event", eventSchema);