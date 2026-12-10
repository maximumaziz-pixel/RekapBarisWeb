ALTER TABLE "Payment"
  ADD COLUMN "notificationClaimedAt" TIMESTAMP(3),
  ADD COLUMN "buyerNotifiedAt" TIMESTAMP(3);

ALTER TABLE "Transaction"
  ADD COLUMN "notificationClaimedAt" TIMESTAMP(3),
  ADD COLUMN "buyerNotifiedAt" TIMESTAMP(3);
