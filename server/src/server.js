import http from "node:http";
import jwt from "jsonwebtoken";
import { Server } from "socket.io";
import { createApp } from "./app.js";
import { connectDatabase } from "./config/db.js";
import ClubMembership from "./models/ClubMembership.js";

await connectDatabase();

const app = createApp();
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  },
});

io.use((socket, next) => {
  try {
    const token = socket.handshake.auth.token;
    socket.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    next(new Error("Authentication required"));
  }
});

io.on("connection", async (socket) => {
  const memberships = await ClubMembership.find({
    userId: socket.user.id,
    status: "active",
  }).select("clubId");

  for (const membership of memberships) {
    socket.join(`club:${membership.clubId}`);
  }
});

const port = process.env.PORT || 5000;
httpServer.listen(port, () => {
  console.log(`ClubSphere API listening on port ${port}`);
});

