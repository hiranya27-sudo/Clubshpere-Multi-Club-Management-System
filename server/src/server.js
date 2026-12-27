import http from "node:http";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/db.js";
import ClubMembership from "./models/ClubMembership.js";
import { setSocketServer, userRoom } from "./services/notificationService.js";

const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret) {
  throw new Error("JWT_SECRET environment variable is required");
}

await connectDatabase();

const app = createApp();
const httpServer = http.createServer(app);

const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  },
});

setSocketServer(io);

io.use((socket, next) => {
  const token = socket.handshake.auth?.token;

  if (typeof token !== "string" || token.length === 0) {
    return next(new Error("Authentication required"));
  }

  try {
    const payload = jwt.verify(token, jwtSecret);

    if (typeof payload !== "object" || typeof payload.id !== "string") {
      return next(new Error("Invalid authentication token"));
    }

    socket.data.userId = payload.id;
    next();
  } catch {
    next(new Error("Invalid or expired token"));
  }
});

io.on("connection", async (socket) => {
  try {
    // Private room for this user's own notifications
    await socket.join(userRoom(socket.data.userId));

    const memberships = await ClubMembership.find({
      userId: socket.data.userId,
      status: "active",
    }).select("clubId");

    const authorizedRooms = memberships.map(
      (membership) => `club:${membership.clubId.toString()}`
    );

    for (const room of authorizedRooms) {
      await socket.join(room);
    }

    // Useful for development verification; the server determines these rooms.
    socket.emit("authorizedClubRooms", authorizedRooms);
  } catch (error) {
    console.error("Could not load socket club memberships:", error);
    socket.disconnect(true);
  }
});

const port = process.env.PORT || 5000;

httpServer.listen(port, () => {
  console.log(`ClubSphere API listening on port ${port}`);
});