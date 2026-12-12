-- Additive, data-safe migration: nullable/defaulted scan fields and a new audit table.
ALTER TABLE "EventRegistration"
  ADD COLUMN IF NOT EXISTS "reRegistrationScannedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "reRegistrationScannedById" TEXT;

CREATE TABLE IF NOT EXISTS "ScoringAuditLog" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL DEFAULT '',
  "tierId" TEXT NOT NULL DEFAULT '',
  "registrationId" TEXT,
  "criterionId" TEXT,
  "actorId" TEXT,
  "actorName" TEXT NOT NULL DEFAULT '',
  "actorRole" TEXT NOT NULL DEFAULT '',
  "field" TEXT NOT NULL DEFAULT '',
  "oldValue" JSONB,
  "newValue" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ScoringAuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "ScoringAuditLog_eventId_tierId_createdAt_idx"
  ON "ScoringAuditLog" ("eventId", "tierId", "createdAt");
CREATE INDEX IF NOT EXISTS "ScoringAuditLog_eventId_registrationId_createdAt_idx"
  ON "ScoringAuditLog" ("eventId", "registrationId", "createdAt");
