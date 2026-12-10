ALTER TABLE "EventRegistration"
ADD COLUMN IF NOT EXISTS "paymentProofKey" TEXT;

ALTER TABLE "EventRegistration"
ADD COLUMN IF NOT EXISTS "registrationFee" INTEGER NOT NULL DEFAULT 0;

DROP INDEX IF EXISTS "EventRegistration_eventId_participantName_key";
DROP INDEX IF EXISTS "EventRegistration_eventId_userId_key";

CREATE INDEX IF NOT EXISTS "EventRegistration_eventId_participantName_idx"
ON "EventRegistration"("eventId", "participantName");

CREATE INDEX IF NOT EXISTS "EventRegistration_eventId_userId_idx"
ON "EventRegistration"("eventId", "userId");
