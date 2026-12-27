
import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

import {
  createAttendanceQrToken,
  verifyAttendanceQrToken,
} from "./attendanceQrToken.js";

test("QR token contains correct session details", () => {
  const token = createAttendanceQrToken({
    clubId: "test-club",
    sessionId: "test-session",
  });

  const result = verifyAttendanceQrToken(token);

  assert.equal(result.clubId, "test-club");
  assert.equal(result.sessionId, "test-session");
  assert.ok(result.expiresAt);
});

test("Tampered QR token is rejected", () => {
  const token = createAttendanceQrToken({
    clubId: "test-club",
    sessionId: "test-session",
  });

  const parts = token.split(".");
  parts[2] =
    (parts[2][0] === "a" ? "b" : "a") +
    parts[2].slice(1);

  const tamperedToken = parts.join(".");

  assert.throws(() => {
    verifyAttendanceQrToken(tamperedToken);
  });
});

test("Normal login JWT cannot be used as QR token", () => {
  const loginToken = jwt.sign(
    { id: "test-user" },
    process.env.JWT_SECRET
  );

  assert.throws(() => {
    verifyAttendanceQrToken(loginToken);
  });
});
