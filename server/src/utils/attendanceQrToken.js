
import jwt from "jsonwebtoken";
import { createHmac, randomUUID } from "node:crypto";

const QR_ISSUER = "clubsphere";
const QR_AUDIENCE = "training-attendance";
const QR_PURPOSE = "attendance-check-in";

// Derive a separate signing key for attendance tokens.
// A QR token must not be usable as a login JWT.
function getQrSigningKey() {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    throw new Error("JWT_SECRET is not configured");
  }

  return createHmac("sha256", secret)
    .update("clubsphere:attendance-qr:v1")
    .digest();
}

// Generate a signed token valid for 2 minutes.
export function createAttendanceQrToken({
  clubId,
  sessionId,
}) {
  if (!clubId || !sessionId) {
    throw new Error("Club ID and session ID are required");
  }

  return jwt.sign(
    {
      purpose: QR_PURPOSE,
      clubId: String(clubId),
      sessionId: String(sessionId),
    },
    getQrSigningKey(),
    {
      algorithm: "HS256",
      expiresIn: "2m",
      issuer: QR_ISSUER,
      audience: QR_AUDIENCE,
      jwtid: randomUUID(),
    }
  );
}

// Validate a QR token and return its session details.
export function verifyAttendanceQrToken(token) {
  if (typeof token !== "string" || !token) {
    throw new Error("QR token is required");
  }

  const payload = jwt.verify(
    token,
    getQrSigningKey(),
    {
      algorithms: ["HS256"],
      issuer: QR_ISSUER,
      audience: QR_AUDIENCE,
    }
  );

  if (
    payload.purpose !== QR_PURPOSE ||
    typeof payload.clubId !== "string" ||
    typeof payload.sessionId !== "string"
  ) {
    throw new Error("Invalid attendance QR payload");
  }

  return {
    clubId: payload.clubId,
    sessionId: payload.sessionId,
    tokenId: payload.jti,
    expiresAt: payload.exp,
  };
}
