ALTER TABLE "EventRegistration"
ADD COLUMN "teamLogoKey" TEXT,
ADD COLUMN "supportingDocumentKey" TEXT;

ALTER TABLE "RegistrationMember"
ADD COLUMN "gender" TEXT,
ADD COLUMN "position" TEXT NOT NULL DEFAULT 'PASUKAN';
