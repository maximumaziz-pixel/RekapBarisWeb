ALTER TABLE "EventRegistration"
ADD COLUMN "scoringNumber" INTEGER;

CREATE UNIQUE INDEX "EventRegistration_eventId_scoringTierId_scoringNumber_key"
ON "EventRegistration"("eventId", "scoringTierId", "scoringNumber");
