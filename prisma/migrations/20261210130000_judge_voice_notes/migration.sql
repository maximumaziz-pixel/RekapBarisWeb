CREATE TABLE "JudgeVoiceNote" (
    "id" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "judgeId" TEXT,
    "judgeName" TEXT NOT NULL,
    "judgeLabel" TEXT NOT NULL,
    "categoryLabel" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "JudgeVoiceNote_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "JudgeVoiceNote_fileKey_key"
ON "JudgeVoiceNote"("fileKey");

CREATE INDEX "JudgeVoiceNote_registrationId_createdAt_idx"
ON "JudgeVoiceNote"("registrationId", "createdAt");

CREATE INDEX "JudgeVoiceNote_expiresAt_idx"
ON "JudgeVoiceNote"("expiresAt");

ALTER TABLE "JudgeVoiceNote"
ADD CONSTRAINT "JudgeVoiceNote_eventId_fkey"
FOREIGN KEY ("eventId") REFERENCES "Event"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "JudgeVoiceNote"
ADD CONSTRAINT "JudgeVoiceNote_registrationId_fkey"
FOREIGN KEY ("registrationId") REFERENCES "EventRegistration"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "JudgeVoiceNote"
ADD CONSTRAINT "JudgeVoiceNote_judgeId_fkey"
FOREIGN KEY ("judgeId") REFERENCES "User"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
