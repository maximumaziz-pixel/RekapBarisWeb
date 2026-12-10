CREATE TABLE "RegistrationMember" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "photoKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RegistrationMember_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "RegistrationMember_registrationId_createdAt_idx"
ON "RegistrationMember"("registrationId", "createdAt");

ALTER TABLE "RegistrationMember"
ADD CONSTRAINT "RegistrationMember_registrationId_fkey"
FOREIGN KEY ("registrationId") REFERENCES "EventRegistration"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
