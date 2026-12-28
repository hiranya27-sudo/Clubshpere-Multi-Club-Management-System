import express from "express";
import cors from "cors";
import authRoutes from "./routes/authRoutes.js";
import clubRoutes from "./routes/clubRoutes.js";
import eventRoutes from "./routes/eventRoutes.js";
import membershipRoutes from "./routes/membershipRoutes.js";
import equipmentRoutes from "./routes/equipmentRoutes.js";
import allocationRoutes from "./routes/allocationRoutes.js";
import announcementRoutes from "./routes/announcementRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import trainingRoutes from "./routes/trainingRoutes.js";
import eventRegistrationRoutes from "./routes/eventRegistrationRoutes.js";
import eventCompetitionRoutes from "./routes/eventCompetitionRoutes.js";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
    })
  );

  app.use(express.json());

  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/clubs", membershipRoutes);
  app.use("/api/clubs", clubRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api/events", eventRegistrationRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api/events", eventRegistrationRoutes);
  app.use("/api/events", eventCompetitionRoutes);
  app.use("/api/equipment", equipmentRoutes);
  app.use("/api/allocations", allocationRoutes);
  app.use("/api/announcements", announcementRoutes);
  app.use("/api/notifications", notificationRoutes);

  // Member 3: Training & Attendance module
  app.use("/api/training", trainingRoutes);
  app.use((error, req, res, next) => {
    console.error(error);

    if (error?.code === 11000) {
      return res.status(409).json({
        message: "Duplicate record",
      });
    }

    if (error?.name === "CastError") {
      return res.status(400).json({
        message: "Invalid identifier",
      });
    }

    if (error?.name === "ValidationError") {
      return res.status(400).json({
        message: error.message,
      });
    }

    res.status(500).json({
      message: "Internal server error",
    });
  });

  return app;
}
