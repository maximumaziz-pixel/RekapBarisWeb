CREATE TYPE "UserRole_new" AS ENUM (
  'ADMIN',
  'TEAM',
  'ORGANIZER',
  'PARTICIPANT',
  'PESERTA',
  'PENYELENGGARA',
  'DEWAN_JURI',
  'TIM_REKAP'
);

ALTER TABLE "User" ALTER COLUMN "role" DROP DEFAULT;
ALTER TABLE "User"
  ALTER COLUMN "role" TYPE "UserRole_new"
  USING (
    CASE
      WHEN "role"::text = 'JURI' THEN 'DEWAN_JURI'
      ELSE "role"::text
    END
  )::"UserRole_new";
DROP TYPE "UserRole";
ALTER TYPE "UserRole_new" RENAME TO "UserRole";
ALTER TABLE "User" ALTER COLUMN "role" SET DEFAULT 'PARTICIPANT'::"UserRole";

CREATE TABLE "JudgeAssignment" (
  "id" UUID NOT NULL,
  "eventId" TEXT NOT NULL,
  "judgeId" TEXT NOT NULL,
  "assignedCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "JudgeAssignment_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "CompetitionScore" ADD COLUMN "judgeId" TEXT;

CREATE UNIQUE INDEX "JudgeAssignment_eventId_judgeId_key" ON "JudgeAssignment"("eventId", "judgeId");
CREATE INDEX "JudgeAssignment_judgeId_idx" ON "JudgeAssignment"("judgeId");
CREATE UNIQUE INDEX "CompetitionScore_registrationId_criterionId_judgeId_key"
  ON "CompetitionScore"("registrationId", "criterionId", "judgeId");

ALTER TABLE "JudgeAssignment"
  ADD CONSTRAINT "JudgeAssignment_eventId_fkey"
  FOREIGN KEY ("eventId") REFERENCES "Event"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "JudgeAssignment"
  ADD CONSTRAINT "JudgeAssignment_judgeId_fkey"
  FOREIGN KEY ("judgeId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CompetitionScore"
  ADD CONSTRAINT "CompetitionScore_judgeId_fkey"
  FOREIGN KEY ("judgeId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
