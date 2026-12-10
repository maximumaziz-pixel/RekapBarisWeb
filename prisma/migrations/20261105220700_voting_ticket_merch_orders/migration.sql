CREATE TYPE "MerchOrderStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'PAYMENT_PENDING', 'PAID');

ALTER TABLE "Event"
ADD COLUMN "votingConfiguration" JSONB,
ADD COLUMN "ticketConfiguration" JSONB;

ALTER TABLE "Payment"
ADD COLUMN "ticketCategory" TEXT,
ADD COLUMN "merchOrderId" TEXT;

CREATE UNIQUE INDEX "Payment_merchOrderId_key" ON "Payment"("merchOrderId");
CREATE INDEX "Payment_eventId_ticketCategory_status_idx" ON "Payment"("eventId", "ticketCategory", "status");

CREATE TABLE "MerchOrder" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "productId" TEXT NOT NULL,
  "variantId" TEXT,
  "quantity" INTEGER NOT NULL,
  "status" "MerchOrderStatus" NOT NULL DEFAULT 'PENDING',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "MerchOrder_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MerchOrder_status_createdAt_idx" ON "MerchOrder"("status", "createdAt");
CREATE INDEX "MerchOrder_userId_createdAt_idx" ON "MerchOrder"("userId", "createdAt");

ALTER TABLE "MerchOrder" ADD CONSTRAINT "MerchOrder_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MerchOrder" ADD CONSTRAINT "MerchOrder_productId_fkey"
FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MerchOrder" ADD CONSTRAINT "MerchOrder_variantId_fkey"
FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_merchOrderId_fkey"
FOREIGN KEY ("merchOrderId") REFERENCES "MerchOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;
