ALTER TABLE "Event"
ADD COLUMN "voting_closed_at" TIMESTAMP(3);

ALTER TABLE "EventSchedule"
ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true;
