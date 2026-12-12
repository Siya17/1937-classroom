ALTER TABLE "Team" ADD COLUMN "capacity" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "DeviceSession"
  ADD COLUMN "nickname" TEXT,
  ADD COLUMN "practiceDone" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "assignment" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "replacementHash" TEXT,
  ADD COLUMN "replacementUntil" TIMESTAMP(3);
UPDATE "Team" t SET "capacity" = GREATEST(3, (SELECT COUNT(*) FROM "DeviceSession" d WHERE d."teamId" = t.id AND d."expiresAt" > NOW()));
