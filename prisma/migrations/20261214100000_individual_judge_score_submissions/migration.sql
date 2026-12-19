CREATE TABLE "JudgeScoreSubmission" (
  "id" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "registrationId" TEXT NOT NULL,
  "judgeId" TEXT NOT NULL,
  "tierId" TEXT NOT NULL DEFAULT '',
  "locked" BOOLEAN NOT NULL DEFAULT TRUE,
  "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "JudgeScoreSubmission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "UnattributedCompetitionScoreReview" (
  "id" TEXT NOT NULL,
  "sourceScoreId" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "registrationId" TEXT NOT NULL,
  "criterionId" TEXT NOT NULL,
  "judgeLabel" TEXT NOT NULL,
  "value" INTEGER NOT NULL,
  "zeroReason" TEXT,
  "scoreCreatedAt" TIMESTAMP(3) NOT NULL,
  "scoreUpdatedAt" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'NEEDS_REVIEW',
  "discoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UnattributedCompetitionScoreReview_pkey" PRIMARY KEY ("id")
);

INSERT INTO "UnattributedCompetitionScoreReview" (
  "id",
  "sourceScoreId",
  "eventId",
  "registrationId",
  "criterionId",
  "judgeLabel",
  "value",
  "zeroReason",
  "scoreCreatedAt",
  "scoreUpdatedAt"
)
SELECT
  'score_review_' || md5(score."id"),
  score."id",
  score."eventId",
  score."registrationId",
  score."criterionId",
  score."judgeLabel",
  score."value",
  score."zeroReason",
  score."createdAt",
  score."updatedAt"
FROM "CompetitionScore" AS score
WHERE score."judgeId" IS NULL;

INSERT INTO "JudgeScoreSubmission" (
  "id",
  "eventId",
  "registrationId",
  "judgeId",
  "tierId",
  "locked",
  "submittedAt",
  "createdAt",
  "updatedAt"
)
SELECT
  'legacy_' || md5(jsonb_build_array(score."eventId", score."registrationId", score."judgeId", criterion."tierId")::text),
  score."eventId",
  score."registrationId",
  score."judgeId",
  criterion."tierId",
  TRUE,
  MAX(score."updatedAt"),
  MIN(score."createdAt"),
  MAX(score."updatedAt")
FROM "CompetitionScore" AS score
JOIN "ScoringCriterion" AS criterion
  ON criterion."id" = score."criterionId"
 AND criterion."eventId" = score."eventId"
JOIN "EventRegistration" AS registration
  ON registration."id" = score."registrationId"
 AND registration."eventId" = score."eventId"
WHERE score."judgeId" IS NOT NULL
GROUP BY score."eventId", score."registrationId", score."judgeId", criterion."tierId";

CREATE UNIQUE INDEX "JudgeScoreSubmission_eventId_registrationId_judgeId_tierId_key"
  ON "JudgeScoreSubmission"("eventId", "registrationId", "judgeId", "tierId");
CREATE UNIQUE INDEX "UnattributedCompetitionScoreReview_sourceScoreId_key"
  ON "UnattributedCompetitionScoreReview"("sourceScoreId");
CREATE INDEX "UnattributedCompetitionScoreReview_eventId_registrationId_status_idx"
  ON "UnattributedCompetitionScoreReview"("eventId", "registrationId", "status");
CREATE UNIQUE INDEX "EventRegistration_id_eventId_key"
  ON "EventRegistration"("id", "eventId");
CREATE INDEX "JudgeScoreSubmission_judgeId_eventId_idx"
  ON "JudgeScoreSubmission"("judgeId", "eventId");
CREATE INDEX "JudgeScoreSubmission_eventId_registrationId_tierId_locked_idx"
  ON "JudgeScoreSubmission"("eventId", "registrationId", "tierId", "locked");

ALTER TABLE "JudgeScoreSubmission"
  ADD CONSTRAINT "JudgeScoreSubmission_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JudgeScoreSubmission"
  ADD CONSTRAINT "JudgeScoreSubmission_registrationId_eventId_fkey"
  FOREIGN KEY ("registrationId", "eventId") REFERENCES "EventRegistration"("id", "eventId")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JudgeScoreSubmission"
  ADD CONSTRAINT "JudgeScoreSubmission_judgeId_fkey"
  FOREIGN KEY ("judgeId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
