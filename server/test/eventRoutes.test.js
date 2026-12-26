import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import ClubMembership from "../src/models/ClubMembership.js";

const JWT_SECRET = "event-routes-test-secret";
process.env.JWT_SECRET = JWT_SECRET;

const testDatabaseName =
  `clubsphere_events_test_${process.pid}_${Date.now()}`;

let server;
let baseUrl;
let adminToken;
let memberToken;
let clubAId;
let clubBId;

before(async () => {
  await mongoose.connect("mongodb://127.0.0.1:27017", {
    dbName: testDatabaseName,
  });

  assert.equal(mongoose.connection.db.databaseName, testDatabaseName);

  const adminId = new mongoose.Types.ObjectId();
  const memberId = new mongoose.Types.ObjectId();
  clubAId = new mongoose.Types.ObjectId().toString();
  clubBId = new mongoose.Types.ObjectId().toString();

  await ClubMembership.create([
    {
      userId: adminId,
      clubId: clubAId,
      role: "Club Admin",
      status: "active",
    },
    {
      userId: adminId,
      clubId: clubBId,
      role: "Club Admin",
      status: "active",
    },
    {
      userId: memberId,
      clubId: clubAId,
      role: "Member",
      status: "active",
    },
  ]);

  adminToken = jwt.sign({ id: adminId.toString() }, JWT_SECRET);
  memberToken = jwt.sign({ id: memberId.toString() }, JWT_SECRET);

  server = createApp().listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  if (mongoose.connection.readyState === 1) {
    if (
      mongoose.connection.db.databaseName.startsWith(
        "clubsphere_events_test_"
      )
    ) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
  }
});

async function request(path, { token, clubId, method = "GET", body } = {}) {
  const headers = {};

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (clubId) {
    headers["x-club-id"] = clubId;
  }
  if (body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body !== undefined && { body: JSON.stringify(body) }),
  });

  const data = response.status === 204 ? null : await response.json();
  return { response, data };
}

function eventPayload(title) {
  const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const end = new Date(start.getTime() + 60 * 60 * 1000);

  return {
    title,
    description: "Test event",
    location: "Test venue",
    startTime: start.toISOString(),
    endTime: end.toISOString(),
  };
}

test("event API enforces CRUD, validation, authorization, and club scoping", async () => {
  const unauthenticated = await request("/api/events", {
    clubId: clubAId,
  });
  assert.equal(unauthenticated.response.status, 401);

  const invalidId = await request("/api/events/not-an-object-id", {
    token: adminToken,
    clubId: clubAId,
  });
  assert.equal(invalidId.response.status, 400);

  const invalidTimes = eventPayload("Invalid time event");
  invalidTimes.endTime = invalidTimes.startTime;

  const invalidCreate = await request("/api/events", {
    token: adminToken,
    clubId: clubAId,
    method: "POST",
    body: invalidTimes,
  });
  assert.equal(invalidCreate.response.status, 400);

  const created = await request("/api/events", {
    token: adminToken,
    clubId: clubAId,
    method: "POST",
    body: eventPayload("Club A event"),
  });
  assert.equal(created.response.status, 201);

  const eventId = created.data.event._id;

  const listed = await request("/api/events", {
    token: memberToken,
    clubId: clubAId,
  });
  assert.equal(listed.response.status, 200);
  assert.ok(listed.data.events.some((event) => event._id === eventId));

  const details = await request(`/api/events/${eventId}`, {
    token: memberToken,
    clubId: clubAId,
  });
  assert.equal(details.response.status, 200);
  assert.equal(details.data.event._id, eventId);

  const memberCreate = await request("/api/events", {
    token: memberToken,
    clubId: clubAId,
    method: "POST",
    body: eventPayload("Member-created event"),
  });
  assert.equal(memberCreate.response.status, 403);

  const memberUpdate = await request(`/api/events/${eventId}`, {
    token: memberToken,
    clubId: clubAId,
    method: "PATCH",
    body: { title: "Unauthorized update" },
  });
  assert.equal(memberUpdate.response.status, 403);

  const memberDelete = await request(`/api/events/${eventId}`, {
    token: memberToken,
    clubId: clubAId,
    method: "DELETE",
  });
  assert.equal(memberDelete.response.status, 403);

  const otherClubEvent = await request("/api/events", {
    token: adminToken,
    clubId: clubBId,
    method: "POST",
    body: eventPayload("Club B event"),
  });
  assert.equal(otherClubEvent.response.status, 201);

  const crossClubDetails = await request(
    `/api/events/${otherClubEvent.data.event._id}`,
    { token: adminToken, clubId: clubAId }
  );
  assert.equal(crossClubDetails.response.status, 404);

  const updated = await request(`/api/events/${eventId}`, {
    token: adminToken,
    clubId: clubAId,
    method: "PATCH",
    body: { title: "Updated event title" },
  });
  assert.equal(updated.response.status, 200);
  assert.equal(updated.data.event.title, "Updated event title");

  const deleted = await request(`/api/events/${eventId}`, {
    token: adminToken,
    clubId: clubAId,
    method: "DELETE",
  });
  assert.equal(deleted.response.status, 204);

  const missingAfterDelete = await request(`/api/events/${eventId}`, {
    token: adminToken,
    clubId: clubAId,
  });
  assert.equal(missingAfterDelete.response.status, 404);
});