import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import ClubMembership from "../src/models/ClubMembership.js";

const JWT_SECRET = "event-workflow-test-secret";
process.env.JWT_SECRET = JWT_SECRET;

const testDatabaseName =
  `clubsphere_event_workflows_test_${process.pid}_${Date.now()}`;

let server;
let baseUrl;
let adminToken;
let memberAToken;
let memberBToken;
let clubAId;
let clubBId;

before(async () => {
  await mongoose.connect("mongodb://127.0.0.1:27017", {
    dbName: testDatabaseName,
  });

  assert.equal(mongoose.connection.db.databaseName, testDatabaseName);

  const adminId = new mongoose.Types.ObjectId();
  const memberAId = new mongoose.Types.ObjectId();
  const memberBId = new mongoose.Types.ObjectId();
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
      userId: memberAId,
      clubId: clubAId,
      role: "Member",
      status: "active",
    },
    {
      userId: memberBId,
      clubId: clubAId,
      role: "Member",
      status: "active",
    },
  ]);

  adminToken = jwt.sign({ id: adminId.toString() }, JWT_SECRET);
  memberAToken = jwt.sign({ id: memberAId.toString() }, JWT_SECRET);
  memberBToken = jwt.sign({ id: memberBId.toString() }, JWT_SECRET);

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
        "clubsphere_event_workflows_test_"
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
    description: "Workflow test event",
    location: "Test venue",
    startTime: start.toISOString(),
    endTime: end.toISOString(),
    categories: ["Open", "Under 18"],
  };
}

test("event registration, fixture, and result workflows are validated and scoped", async () => {
  const createdEvent = await request("/api/events", {
    token: adminToken,
    clubId: clubAId,
    method: "POST",
    body: eventPayload("Workflow event"),
  });
  assert.equal(createdEvent.response.status, 201);

  const eventId = createdEvent.data.event._id;

  const invalidCategory = await request(
    `/api/events/${eventId}/registrations`,
    {
      token: memberAToken,
      clubId: clubAId,
      method: "POST",
      body: { category: "Not a category" },
    }
  );
  assert.equal(invalidCategory.response.status, 400);

  const registrationA = await request(
    `/api/events/${eventId}/registrations`,
    {
      token: memberAToken,
      clubId: clubAId,
      method: "POST",
      body: { category: "Open" },
    }
  );
  assert.equal(registrationA.response.status, 201);

  const registrationId = registrationA.data.registration._id;

  const duplicateRegistration = await request(
    `/api/events/${eventId}/registrations`,
    {
      token: memberAToken,
      clubId: clubAId,
      method: "POST",
      body: { category: "Open" },
    }
  );
  assert.equal(duplicateRegistration.response.status, 409);

  const registrationB = await request(
    `/api/events/${eventId}/registrations`,
    {
      token: memberBToken,
      clubId: clubAId,
      method: "POST",
      body: { category: "Open" },
    }
  );
  assert.equal(registrationB.response.status, 201);

  const registrations = await request(
    `/api/events/${eventId}/registrations`,
    { token: adminToken, clubId: clubAId }
  );
  assert.equal(registrations.response.status, 200);
  assert.equal(registrations.data.registrations.length, 2);

  const memberCannotListAll = await request(
    `/api/events/${eventId}/registrations`,
    { token: memberAToken, clubId: clubAId }
  );
  assert.equal(memberCannotListAll.response.status, 403);

  const fixturePayload = {
    category: "Open",
    round: 1,
    fixtureNumber: 1,
    participantARegistrationId: registrationId,
    participantBRegistrationId: registrationB.data.registration._id,
    scheduledAt: new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString(),
  };

  const fixture = await request(`/api/events/${eventId}/fixtures`, {
    token: adminToken,
    clubId: clubAId,
    method: "POST",
    body: fixturePayload,
  });
  assert.equal(fixture.response.status, 201);

  const duplicateFixture = await request(
    `/api/events/${eventId}/fixtures`,
    {
      token: adminToken,
      clubId: clubAId,
      method: "POST",
      body: fixturePayload,
    }
  );
  assert.equal(duplicateFixture.response.status, 409);

  const memberCannotCreateFixture = await request(
    `/api/events/${eventId}/fixtures`,
    {
      token: memberAToken,
      clubId: clubAId,
      method: "POST",
      body: fixturePayload,
    }
  );
  assert.equal(memberCannotCreateFixture.response.status, 403);

  const blockedCancellation = await request(
    `/api/events/${eventId}/registrations/mine`,
    {
      token: memberAToken,
      clubId: clubAId,
      method: "DELETE",
    }
  );
  assert.equal(blockedCancellation.response.status, 409);

  const invalidFixtureParticipants = await request(
    `/api/events/${eventId}/fixtures`,
    {
      token: adminToken,
      clubId: clubAId,
      method: "POST",
      body: {
        ...fixturePayload,
        fixtureNumber: 2,
        participantBRegistrationId: registrationId,
      },
    }
  );
  assert.equal(invalidFixtureParticipants.response.status, 400);

  const resultPayload = {
    registrationId,
    placement: 1,
    score: 9.5,
    notes: "Final",
  };

  const result = await request(`/api/events/${eventId}/results`, {
    token: adminToken,
    clubId: clubAId,
    method: "POST",
    body: resultPayload,
  });
  assert.equal(result.response.status, 201);

  const duplicateResult = await request(
    `/api/events/${eventId}/results`,
    {
      token: adminToken,
      clubId: clubAId,
      method: "POST",
      body: resultPayload,
    }
  );
  assert.equal(duplicateResult.response.status, 409);

  const memberCannotCreateResult = await request(
    `/api/events/${eventId}/results`,
    {
      token: memberAToken,
      clubId: clubAId,
      method: "POST",
      body: resultPayload,
    }
  );
  assert.equal(memberCannotCreateResult.response.status, 403);

  const listedResults = await request(`/api/events/${eventId}/results`, {
    token: memberAToken,
    clubId: clubAId,
  });
  assert.equal(listedResults.response.status, 200);
  assert.equal(listedResults.data.results[0].placement, 1);

  const updatedResult = await request(
    `/api/events/${eventId}/results/${result.data.result._id}`,
    {
      token: adminToken,
      clubId: clubAId,
      method: "PATCH",
      body: { placement: 2 },
    }
  );
  assert.equal(updatedResult.response.status, 200);
  assert.equal(updatedResult.data.result.placement, 2);

  const eventWithWorkflowData = await request(`/api/events/${eventId}`, {
    token: adminToken,
    clubId: clubAId,
    method: "DELETE",
  });
  assert.equal(eventWithWorkflowData.response.status, 409);

  const cancelledFixture = await request(
    `/api/events/${eventId}/fixtures/${fixture.data.fixture._id}`,
    {
      token: adminToken,
      clubId: clubAId,
      method: "PATCH",
      body: { status: "cancelled" },
    }
  );
  assert.equal(cancelledFixture.response.status, 200);

  const cancelledRegistration = await request(
    `/api/events/${eventId}/registrations/mine`,
    {
      token: memberAToken,
      clubId: clubAId,
      method: "DELETE",
    }
  );
  assert.equal(cancelledRegistration.response.status, 200);

  const reactivatedRegistration = await request(
    `/api/events/${eventId}/registrations`,
    {
      token: memberAToken,
      clubId: clubAId,
      method: "POST",
      body: { category: "Under 18" },
    }
  );
  assert.equal(reactivatedRegistration.response.status, 200);
  assert.equal(reactivatedRegistration.data.registration._id, registrationId);
  assert.equal(
    reactivatedRegistration.data.registration.category,
    "Under 18"
  );

  const otherClubEvent = await request("/api/events", {
    token: adminToken,
    clubId: clubBId,
    method: "POST",
    body: eventPayload("Other club event"),
  });
  assert.equal(otherClubEvent.response.status, 201);

  const crossClubFixtures = await request(
    `/api/events/${otherClubEvent.data.event._id}/fixtures`,
    { token: adminToken, clubId: clubAId }
  );
  assert.equal(crossClubFixtures.response.status, 404);
});