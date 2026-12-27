import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createApp } from "./app.js";
import User from "./models/User.js";
import Club from "./models/Club.js";
import ClubMembership from "./models/ClubMembership.js";
import { CLUB_ROLE } from "./constants/clubRoles.js";

process.env.JWT_SECRET = "clubsphere-test-secret";

let mongo;
let app;

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  app = createApp();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Club.deleteMany({}),
    ClubMembership.deleteMany({}),
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

async function registerAndLogin() {
  await request(app).post("/api/auth/register").send({
    name: "Test Admin",
    email: "admin@example.com",
    password: "password123",
  });

  const response = await request(app).post("/api/auth/login").send({
    email: "admin@example.com",
    password: "password123",
  });

  return response.body.token;
}

test("registers and logs in a user", async () => {
  await request(app).post("/api/auth/register").send({
    name: "Test User",
    email: "test@example.com",
    password: "password123",
  }).expect(201);

  await request(app).post("/api/auth/login").send({
    email: "test@example.com",
    password: "password123",
  }).expect(200).expect(({ body }) => {
    expect(body.token).toBeTruthy();
  });
});

test("rejects duplicate email registration", async () => {
  await registerAndLogin();

  await request(app).post("/api/auth/register").send({
    name: "Second Name",
    email: "admin@example.com",
    password: "password123",
  }).expect(409);
});

test("rejects invalid login", async () => {
  await request(app).post("/api/auth/login").send({
    email: "missing@example.com",
    password: "wrongpassword",
  }).expect(401);
});

test("rejects protected routes without a token", async () => {
  await request(app).get("/api/clubs").expect(401);
});

test("creates a club and Club Admin membership", async () => {
  const token = await registerAndLogin();

  const response = await request(app)
    .post("/api/clubs")
    .set("Authorization", `Bearer ${token}`)
    .send({
      name: "Football Club",
      sport: "Football",
      description: "Test club",
    })
    .expect(201);

  const membership = await ClubMembership.findOne({
    clubId: response.body.club._id,
  });

  expect(membership.role).toBe("Club Admin");
  expect(membership.status).toBe("active");
});

test("allows club admin to update a club", async () => {
  const token = await registerAndLogin();

  const created = await request(app)
    .post("/api/clubs")
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "Old Name", sport: "Football" })
    .expect(201);

  await request(app)
    .patch(`/api/clubs/${created.body.club._id}`)
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "New Name" })
    .expect(200);
});

test("prevents a normal member from updating a club", async () => {
  const adminToken = await registerAndLogin();

  const created = await request(app)
    .post("/api/clubs")
    .set("Authorization", `Bearer ${adminToken}`)
    .send({ name: "Football Club", sport: "Football" })
    .expect(201);

  await request(app)
    .post("/api/auth/register")
    .send({
      name: "Normal Member",
      email: "member@example.com",
      password: "password123",
    })
    .expect(201);

  await ClubMembership.create({
    userId: (
      await User.findOne({ email: "member@example.com" })
    )._id,
    clubId: created.body.club._id,
    role: CLUB_ROLE.MEMBER,
    status: "active",
  });

  const login = await request(app)
    .post("/api/auth/login")
    .send({
      email: "member@example.com",
      password: "password123",
    })
    .expect(200);

  await request(app)
    .patch(`/api/clubs/${created.body.club._id}`)
    .set("Authorization", `Bearer ${login.body.token}`)
    .send({ name: "Unauthorized Change" })
    .expect(403);
});

test("applies roles per club instead of globally per user", async () => {
  const token = await registerAndLogin();

  const adminClubResponse = await request(app)
    .post("/api/clubs")
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "Admin Club", sport: "Football" })
    .expect(201);

  const memberClubResponse = await request(app)
    .post("/api/clubs")
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "Member Club", sport: "Basketball" })
    .expect(201);

  const user = await User.findOne({ email: "admin@example.com" });
  await ClubMembership.updateOne(
    { userId: user._id, clubId: memberClubResponse.body.club._id },
    { $set: { role: CLUB_ROLE.MEMBER } }
  );

  await request(app)
    .patch(`/api/clubs/${adminClubResponse.body.club._id}`)
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "Updated Admin Club" })
    .expect(200);

  await request(app)
    .patch(`/api/clubs/${memberClubResponse.body.club._id}`)
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "Unauthorized Update" })
    .expect(403);
});

test("allows switching only to an active membership", async () => {
  const token = await registerAndLogin();

  const created = await request(app)
    .post("/api/clubs")
    .set("Authorization", `Bearer ${token}`)
    .send({ name: "Football Club", sport: "Football" })
    .expect(201);

  await request(app)
    .post("/api/auth/active-club")
    .set("Authorization", `Bearer ${token}`)
    .send({ clubId: created.body.club._id })
    .expect(200);

  await request(app)
    .post("/api/auth/active-club")
    .set("Authorization", `Bearer ${token}`)
    .send({ clubId: new mongoose.Types.ObjectId() })
    .expect(403);
});