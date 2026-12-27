import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "./app.js";
import User from "./models/User.js";
import ClubMembership from "./models/ClubMembership.js";
import Equipment from "./models/Equipment.js";
import EquipmentAllocation from "./models/EquipmentAllocation.js";
import { CLUB_ROLE } from "./constants/clubRoles.js";

process.env.JWT_SECRET = "clubsphere-test-secret";

const clubId = new mongoose.Types.ObjectId().toString();
const otherClubId = new mongoose.Types.ObjectId().toString();
const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

let mongo;
let app;
let admin;
let member;
let outsider;
let ball;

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

const checkOut = (quantity, person = admin, borrower = member) =>
  call("post", "/api/allocations", person, {
    equipmentId: ball.id,
    userId: borrower.id,
    quantity,
    dueDate: tomorrow,
  });

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    ClubMembership.deleteMany({}),
    Equipment.deleteMany({}),
    EquipmentAllocation.deleteMany({}),
  ]);
  admin = await addUser("admin", clubId, CLUB_ROLE.ADMIN);
  member = await addUser("member", clubId, CLUB_ROLE.MEMBER);
  outsider = await addUser("outsider", otherClubId, CLUB_ROLE.ADMIN);
  ball = await Equipment.create({ clubId, name: "Football", totalQuantity: 10 });
});

const stock = async () => {
  const item = await Equipment.findById(ball.id);
  return [item.totalQuantity, item.availableQuantity];
};

test("check-out reduces the available stock but not the total", async () => {
  await checkOut(3).expect(201);
  expect(await stock()).toEqual([10, 7]);
});

test("rejects more than the available stock", async () => {
  await checkOut(11).expect(409);
  expect(await stock()).toEqual([10, 10]);
});

test.each([-5, 0, 1.5, "3"])("rejects invalid quantity %p", async (quantity) => {
  await checkOut(quantity).expect(400);
  expect(await stock()).toEqual([10, 10]);
});

test("two check-outs at the same time cannot oversell", async () => {
  const results = await Promise.all([checkOut(6), checkOut(6)]);
  expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
  expect(await stock()).toEqual([10, 4]);
});

test("only members of the club can borrow", async () => {
  await checkOut(1, admin, outsider).expect(400);
});

test("a normal member cannot check out, and an outsider cannot use this club", async () => {
  await checkOut(1, member).expect(403);
  await checkOut(1, outsider).expect(403);
});

test("return puts good items back and removes damaged and lost ones", async () => {
  const { body } = await checkOut(5).expect(201);
  const path = `/api/allocations/${body.allocation._id}/return`;

  await call("patch", path, admin, { damagedQuantity: 4, lostQuantity: 2 }).expect(400);
  await call("patch", path, admin, { damagedQuantity: 1, lostQuantity: 1 }).expect(200);
  expect(await stock()).toEqual([8, 8]);

  await call("patch", path, admin, {}).expect(404);
  expect(await stock()).toEqual([8, 8]);
});

test("members see only their own loans", async () => {
  await checkOut(1, admin, admin).expect(201);
  await checkOut(1).expect(201);

  const all = await call("get", "/api/allocations", admin).expect(200);
  const own = await call("get", "/api/allocations", member).expect(200);
  expect(all.body.allocations).toHaveLength(2);
  expect(own.body.allocations).toHaveLength(1);
});

test("equipment on loan cannot be deleted or cut below the loaned amount", async () => {
  await checkOut(4).expect(201);
  const path = `/api/equipment/${ball.id}`;

  await call("delete", path, admin).expect(409);
  await call("patch", path, admin, { totalQuantity: 3 }).expect(409);
  await call("patch", path, admin, { totalQuantity: 12 }).expect(200);
  expect(await stock()).toEqual([12, 8]);
});

test("items saved before availableQuantity existed still work", async () => {
  await Equipment.collection.updateOne({ _id: ball._id }, { $unset: { availableQuantity: "" } });
  await checkOut(3).expect(201);
  expect(await stock()).toEqual([10, 7]);
});
