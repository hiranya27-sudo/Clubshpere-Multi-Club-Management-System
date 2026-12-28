import { before, test } from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

import {
  createAttendanceQrToken,
} from "../utils/attendanceQrToken.js";

const BASE_URL = process.env.TEST_API_BASE_URL || "http://127.0.0.1:5000";
const authToken = process.env.TEST_AUTH_TOKEN;
const clubId = process.env.TEST_CLUB_ID;

if (!authToken || !clubId || !process.env.JWT_SECRET) {
  throw new Error("Test credentials or JWT_SECRET are missing");
}

const authorization = authToken.startsWith("Bearer ")
  ? authToken
  : `Bearer ${authToken}`;

let sessionId;
let validQrToken;

async function post(path, body, authenticated = true) {
  const headers = {
    "Content-Type": "application/json",
    "x-club-id": clubId,
  };

  if (authenticated) {
    headers.Authorization = authorization;
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  const data = await response.json().catch(() => ({}));

  return {
    status: response.status,
    data,
  };
}

// Create one active training session for all security tests.
before(async () => {
  const now = Date.now();

  const created = await post("/api/training", {
    title: `QR Security Test ${randomUUID().slice(0, 8)}`,
    description: "Automated attendance security testing",
    location: "Test Ground",
    startTime: new Date(now - 120000).toISOString(),
    endTime: new Date(now + 1200000).toISOString(),
  });

  assert.equal(created.status, 201);
  sessionId = created.data.session._id;

  const result = await post(`/api/training/${sessionId}/qr`, {});

  assert.equal(result.status, 200);
  assert.ok(result.data.qrToken);

  validQrToken = result.data.qrToken;
});

test("Invalid and tampered tokens are rejected", async () => {
  const invalid = await post("/api/training/attendance/check-in", {
    qrToken: "invalid-token",
  });

  assert.equal(invalid.status, 400);

  const parts = validQrToken.split(".");
  parts[2] =
    (parts[2][0] === "a" ? "b" : "a") +
    parts[2].slice(1);

  const tampered = await post("/api/training/attendance/check-in", {
    qrToken: parts.join("."),
  });

  assert.equal(tampered.status, 400);
});

test("Expired QR tokens are rejected", async () => {
  const key = createHmac("sha256", process.env.JWT_SECRET)
    .update("clubsphere:attendance-qr:v1")
    .digest();

  const expiredToken = jwt.sign(
    {
      purpose: "attendance-check-in",
      clubId,
      sessionId,
    },
    key,
    {
      algorithm: "HS256",
      expiresIn: -5,
      issuer: "clubsphere",
      audience: "training-attendance",
    }
  );

  const result = await post("/api/training/attendance/check-in", {
    qrToken: expiredToken,
  });

  assert.equal(result.status, 410);
});

test("QR tokens from another club are rejected", async () => {
  const otherClubId = randomBytes(12).toString("hex");

  const foreignToken = createAttendanceQrToken({
    clubId: otherClubId,
    sessionId,
  });

  const result = await post("/api/training/attendance/check-in", {
    qrToken: foreignToken,
  });

  assert.equal(result.status, 403);
});

test("Unauthenticated check-in is rejected", async () => {
  const result = await post(
    "/api/training/attendance/check-in",
    { qrToken: validQrToken },
    false
  );

  assert.equal(result.status, 401);
});

test("Five simultaneous check-ins produce one attendance record", async () => {
  const attempts = await Promise.all(
    Array.from({ length: 5 }, () =>
      post("/api/training/attendance/check-in", {
        qrToken: validQrToken,
      })
    )
  );

  const statuses = attempts
    .map((attempt) => attempt.status)
    .sort((a, b) => a - b);

  assert.deepEqual(statuses, [201, 409, 409, 409, 409]);
});
