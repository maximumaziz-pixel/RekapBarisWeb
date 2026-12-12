CREATE INDEX CONCURRENTLY IF NOT EXISTS "EventRegistration_userId_createdAt_idx"
  ON "EventRegistration" ("userId", "createdAt");
