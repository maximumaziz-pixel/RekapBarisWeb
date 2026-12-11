-- Add coach/official name and contact WhatsApp number to event registrations.
-- Idempotent so it can resume from a partially applied state.

ALTER TABLE "EventRegistration"
ADD COLUMN IF NOT EXISTS "coachName" TEXT NOT NULL DEFAULT '';

ALTER TABLE "EventRegistration"
ADD COLUMN IF NOT EXISTS "contactWhatsApp" TEXT NOT NULL DEFAULT '';
