ALTER TABLE "Team" ADD COLUMN "leaderSessionId" TEXT;
-- Keep an existing device in control for rooms created before leadership.
UPDATE "Team" t SET "leaderSessionId" = (
  SELECT d.id FROM "DeviceSession" d
  WHERE d."teamId" = t.id AND d."expiresAt" > CURRENT_TIMESTAMP
  ORDER BY d."expiresAt", d.id LIMIT 1
);
