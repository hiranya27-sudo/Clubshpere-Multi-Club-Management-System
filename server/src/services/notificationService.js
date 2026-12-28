import Notification from "../models/Notification.js";

let io = null;

// server.js calls this once at start-up, so routes can send live messages
export function setSocketServer(socketServer) {
  io = socketServer;
}

// Each user has a private room, so only they receive their notifications
export function userRoom(userId) {
  return `user:${userId}`;
}

// Saves one notification per user, then sends it to anyone who is online.
// Users who are offline see it in their list the next time they log in.
export async function notifyUsers({ userIds, clubId, message }) {
  try {
    const notifications = await Notification.insertMany(
      userIds.map((userId) => ({ userId, clubId, message }))
    );
    for (const notification of notifications) {
      io?.to(userRoom(notification.userId)).emit("notification", notification);
    }
  } catch (error) {
    // The announcement or loan is already saved, so do not fail that request.
    console.error("Could not send notifications:", error);
  }
}
