-- Gelombang 1: penambahan kolom ADITIF saja (aman untuk data produksi).
-- Semua kolom opsional (nullable) atau punya DEFAULT, tanpa DROP/ALTER TYPE.
-- Idempoten (IF NOT EXISTS) agar aman dijalankan ulang.

-- Poin 7: avatar profil untuk semua peran akun.
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "avatarUrl" TEXT;

-- Poin 2 & 4: kunci "event terlaksana" yang dapat di-toggle bebas.
ALTER TABLE "Event" ADD COLUMN IF NOT EXISTS "isCompleted" BOOLEAN NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS "Event_isCompleted_idx" ON "Event" ("isCompleted");
UPDATE "Event" SET "isCompleted" = true WHERE "status" = 'COMPLETED';

-- Poin 1: jadwal penutupan yang tersimpan langsung per tingkatan event.
CREATE TABLE IF NOT EXISTS "EventTier" (
  "id" TEXT NOT NULL,
  "eventId" TEXT,
  "tierId" TEXT NOT NULL DEFAULT '',
  "name" TEXT NOT NULL DEFAULT '',
  "votingClosedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "EventTier_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "EventTier_eventId_tierId_key" ON "EventTier" ("eventId", "tierId");
CREATE INDEX IF NOT EXISTS "EventTier_eventId_votingClosedAt_idx" ON "EventTier" ("eventId", "votingClosedAt");
DO $$ BEGIN
  ALTER TABLE "EventTier" ADD CONSTRAINT "EventTier_eventId_fkey"
    FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Poin 8: kategori tiket ternormalisasi, tetap mempertahankan konfigurasi JSON lama.
CREATE TABLE IF NOT EXISTS "TicketCategory" (
  "id" TEXT NOT NULL,
  "eventId" TEXT,
  "categoryKey" TEXT NOT NULL DEFAULT '',
  "name" TEXT NOT NULL DEFAULT '',
  "price" INTEGER NOT NULL DEFAULT 0,
  "quota" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TicketCategory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "TicketCategory_eventId_categoryKey_key"
  ON "TicketCategory" ("eventId", "categoryKey");
CREATE INDEX IF NOT EXISTS "TicketCategory_eventId_active_idx"
  ON "TicketCategory" ("eventId", "active");
DO $$ BEGIN
  ALTER TABLE "TicketCategory" ADD CONSTRAINT "TicketCategory_eventId_fkey"
    FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Poin 9: token QR daftar ulang peserta (terisi saat daftar ulang diverifikasi).
ALTER TABLE "EventRegistration" ADD COLUMN IF NOT EXISTS "reRegistrationQrToken" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "EventRegistration_reRegistrationQrToken_key"
  ON "EventRegistration" ("reRegistrationQrToken");

-- Poin 8: kategori tiket pada record tiket + QR sekali pakai berlaku 1 hari.
ALTER TABLE "Ticket" ADD COLUMN IF NOT EXISTS "ticketCategory" TEXT;
ALTER TABLE "Ticket" ADD COLUMN IF NOT EXISTS "ticketCategoryId" TEXT;
ALTER TABLE "Ticket" ADD COLUMN IF NOT EXISTS "qrToken" TEXT;
ALTER TABLE "Ticket" ADD COLUMN IF NOT EXISTS "validDate" TIMESTAMP(3);
ALTER TABLE "Ticket" ADD COLUMN IF NOT EXISTS "isUsed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Ticket" ADD COLUMN IF NOT EXISTS "usedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX IF NOT EXISTS "Ticket_qrToken_key" ON "Ticket" ("qrToken");
CREATE INDEX IF NOT EXISTS "Ticket_validDate_idx" ON "Ticket" ("validDate");
ALTER TABLE "Payment" ADD COLUMN IF NOT EXISTS "ticketCategoryId" TEXT;
DO $$ BEGIN
  ALTER TABLE "Ticket" ADD CONSTRAINT "Ticket_ticketCategoryId_fkey"
    FOREIGN KEY ("ticketCategoryId") REFERENCES "TicketCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "Payment" ADD CONSTRAINT "Payment_ticketCategoryId_fkey"
    FOREIGN KEY ("ticketCategoryId") REFERENCES "TicketCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
