ALTER TABLE "EventRegistration"
ADD COLUMN "scoringPhaseRecaps" JSONB NOT NULL DEFAULT '{}'::jsonb;
