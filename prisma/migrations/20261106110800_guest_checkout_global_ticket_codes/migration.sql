-- Make account ownership optional for orders and transactions.
ALTER TABLE "Order"
  ADD COLUMN "buyerName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "buyerPhone" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "buyerEmail" TEXT,
  ALTER COLUMN "userId" DROP NOT NULL;

ALTER TABLE "Order" DROP CONSTRAINT "Order_userId_fkey";
ALTER TABLE "Order"
  ADD CONSTRAINT "Order_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Transaction"
  ADD COLUMN "buyerName" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "buyerPhone" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "buyerEmail" TEXT,
  ALTER COLUMN "userId" DROP NOT NULL;

ALTER TABLE "Transaction" DROP CONSTRAINT "Transaction_userId_fkey";
ALTER TABLE "Transaction"
  ADD CONSTRAINT "Transaction_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

-- Keep legacy payment-issued tickets usable while allowing transaction tickets.
ALTER TABLE "Ticket"
  ADD COLUMN "ticketCode" TEXT,
  ADD COLUMN "qrCodeUrl" TEXT,
  ADD COLUMN "isRedeemed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "orderId" TEXT,
  ALTER COLUMN "paymentId" DROP NOT NULL,
  ALTER COLUMN "scheduleId" DROP NOT NULL,
  ALTER COLUMN "buyerName" DROP NOT NULL,
  ALTER COLUMN "buyerPhone" DROP NOT NULL;

UPDATE "Ticket" SET "ticketCode" = "code" WHERE "ticketCode" IS NULL;

ALTER TABLE "Ticket" ALTER COLUMN "ticketCode" SET NOT NULL;
CREATE UNIQUE INDEX "Ticket_ticketCode_key" ON "Ticket"("ticketCode");
CREATE INDEX "Ticket_orderId_idx" ON "Ticket"("orderId");
ALTER TABLE "Ticket"
  ADD CONSTRAINT "Ticket_orderId_fkey"
  FOREIGN KEY ("orderId") REFERENCES "Transaction"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
