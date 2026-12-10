CREATE TYPE "ReRegistrationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "RegistrationReRegistration" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "status" "ReRegistrationStatus" NOT NULL DEFAULT 'PENDING',
    "roster" JSONB NOT NULL,
    "teamLogoKey" TEXT NOT NULL,
    "supportingDocumentKey" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "RegistrationReRegistration_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "Payment" ADD COLUMN "supportMessage" TEXT;

CREATE UNIQUE INDEX "RegistrationReRegistration_registrationId_key"
ON "RegistrationReRegistration"("registrationId");

CREATE INDEX "RegistrationReRegistration_status_updatedAt_idx"
ON "RegistrationReRegistration"("status", "updatedAt");

ALTER TABLE "RegistrationReRegistration"
ADD CONSTRAINT "RegistrationReRegistration_registrationId_fkey"
FOREIGN KEY ("registrationId") REFERENCES "EventRegistration"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
