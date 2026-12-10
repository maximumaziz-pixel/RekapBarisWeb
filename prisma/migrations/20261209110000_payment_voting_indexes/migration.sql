-- Add composite indexes for the public voting, ticketing, and leaderboard
-- aggregation queries that spike when voting closes and results are announced.
--
-- The index names match Prisma's default so `prisma migrate status` stays
-- clean and no drift is reported.

CREATE INDEX IF NOT EXISTS "Payment_eventId_type_status_registrationId_idx"
ON "Payment" ("eventId", "type", "status", "registrationId");

CREATE INDEX IF NOT EXISTS "Payment_eventId_type_status_ticketCategory_idx"
ON "Payment" ("eventId", "type", "status", "ticketCategory");
