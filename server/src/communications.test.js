import { jest } from "@jest/globals";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "./app.js";
import User from "./models/User.js";
import Club from "./models/Club.js";
import ClubMembership from "./models/ClubMembership.js";
import Equipment from "./models/Equipment.js";
import Announcement from "./models/Announcement.js";
import Notification from "./models/Notification.js";
import { CLUB_ROLE } from "./constants/clubRoles.js";
import { setSocketServer } from "./services/notificationService.js";

process.env.JWT_SECRET = "clubsphere-test-secret";

let mongo;
let app;
let clubId;
let otherClubId;
let admin;
let member;
let outsider;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = createApp();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});

async function addUser(name, club, role) {
  const user = await User.create({ name, email: `${name}@example.com`, passwordHash: "x" });
  await ClubMembership.create({ userId: user.id, clubId: club, role });
  return { id: user.id, token: jwt.sign({ id: user.id }, process.env.JWT_SECRET) };
}

function call(method, path, person, body, club = clubId) {
  return request(app)[method](path)
    .set("Authorization", `Bearer ${person.token}`)
    .set("x-club-id", club)
    .send(body);
}

const post = (person = admin) =>
  call("post", "/api/announcements", person, { title: "No practice", body: "Ground is wet" });

beforeEach(async () => {
  setSocketServer(null);
  await Promise.all(
    [User, Club, ClubMembership, Equipment, Announcement, Notification].map((model) =>
      model.deleteMany({})
    )
  );
  clubId = (await Club.create({ name: "Green Park FC", sport: "Football" })).id;
  otherClubId = (await Club.create({ name: "Lake Rugby", sport: "Rugby" })).id;
  admin = await addUser("admin", clubId, CLUB_ROLE.ADMIN);
  member = await addUser("member", clubId, CLUB_ROLE.MEMBER);
  outsider = await addUser("outsider", otherClubId, CLUB_ROLE.ADMIN);
});

test("an admin can create, edit and delete an announcement", async () => {
  const { body } = await post().expect(201);
  const path = `/api/announcements/${body.announcement._id}`;

  await call("patch", path, admin, { title: "Practice is on" }).expect(200);
  const list = await call("get", "/api/announcements", member).expect(200);
  expect(list.body.announcements[0].title).toBe("Practice is on");

  await call("delete", path, admin).expect(204);
  await call("delete", path, admin).expect(404);
});

test("an announcement needs a title and a message", async () => {
  await call("post", "/api/announcements", admin, { title: " ", body: "Hi" }).expect(400);
  await call("post", "/api/announcements", admin, { title: "Hi" }).expect(400);
});

test("a normal member cannot post, and another club cannot edit", async () => {
  await post(member).expect(403);
  const { body } = await post().expect(201);
  await call(
    "patch",
    `/api/announcements/${body.announcement._id}`,
    outsider,
    { title: "Hacked" },
    otherClubId
  ).expect(404);
});

test("an announcement notifies the other members of that club only", async () => {
  await post().expect(201);
  const saved = await Notification.find({});
  expect(saved.map((item) => item.userId.toString())).toEqual([member.id]);
});

test("a notification is sent live to that user's private room", async () => {
  const emit = jest.fn();
  const to = jest.fn(() => ({ emit }));
  setSocketServer({ to });

  await post().expect(201);
  expect(to).toHaveBeenCalledWith(`user:${member.id}`);
  expect(emit.mock.calls[0][0]).toBe("notification");
  expect(emit.mock.calls[0][1].message).toBe("New announcement: No practice");
});

test("borrowing and returning equipment notifies the borrower", async () => {
  const ball = await Equipment.create({ clubId, name: "Football", totalQuantity: 5 });
  const loan = await call("post", "/api/allocations", admin, {
    equipmentId: ball.id,
    userId: member.id,
    quantity: 2,
    dueDate: new Date(Date.now() + 86400000).toISOString(),
  }).expect(201);
  await call("patch", `/api/allocations/${loan.body.allocation._id}/return`, admin, {}).expect(200);

  const messages = (await Notification.find({ userId: member.id }).sort({ _id: 1 })).map((item) => item.message);
  expect(messages).toHaveLength(2);
  expect(messages.join()).toMatch(/You borrowed 2 × Football.*return of 2 × Football/);
});

test("users can only see and read their own notifications", async () => {
  await post().expect(201);
  const list = await call("get", "/api/notifications", member).expect(200);
  expect(list.body.unreadCount).toBe(1);
  const path = `/api/notifications/${list.body.notifications[0]._id}/read`;

  await call("patch", path, outsider).expect(404);
  await call("patch", path, member).expect(200);
  const after = await call("get", "/api/notifications", member).expect(200);
  expect(after.body.unreadCount).toBe(0);
});

test("mark all as read changes only my notifications", async () => {
  await Notification.create([
    { userId: member.id, clubId, message: "a" },
    { userId: member.id, clubId, message: "b" },
    { userId: outsider.id, clubId: otherClubId, message: "c" },
  ]);
  await call("patch", "/api/notifications/read-all", member).expect(204);
  expect(await Notification.countDocuments({ read: false })).toBe(1);
});
