-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'EVENT_STAFF';

-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "receiptSignatoryName" TEXT,
ADD COLUMN     "receiptSignatureKey" TEXT,
ADD COLUMN     "receiptStampKey" TEXT;

-- AlterTable
ALTER TABLE "EventRegistration" ADD COLUMN     "receiptIssuedAt" TIMESTAMP(3),
ADD COLUMN     "receiptNumber" TEXT,
ADD COLUMN     "receiptVerificationCode" TEXT,
ADD COLUMN     "receiptVerifiedById" TEXT;

-- CreateTable
CREATE TABLE "EventStaffAccess" (
    "id" TEXT NOT NULL,
    "eventId" TEXT,
    "userId" TEXT,
    "division" TEXT NOT NULL DEFAULT 'CUSTOM',
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventStaffAccess_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogEntry" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'Layanan Platform',
    "title" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "features" JSONB NOT NULL DEFAULT '[]',
    "priceText" TEXT NOT NULL DEFAULT 'Gratis',
    "priceNote" TEXT NOT NULL DEFAULT '',
    "imageUrl" TEXT NOT NULL DEFAULT '',
    "icon" TEXT NOT NULL DEFAULT 'sparkles',
    "accent" TEXT NOT NULL DEFAULT 'blue',
    "badge" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatalogEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CatalogSeedState" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "seeded" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CatalogSeedState_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EventStaffAccess_userId_idx" ON "EventStaffAccess"("userId");

-- CreateIndex
CREATE INDEX "EventStaffAccess_eventId_division_idx" ON "EventStaffAccess"("eventId", "division");

-- CreateIndex
CREATE UNIQUE INDEX "EventStaffAccess_eventId_userId_key" ON "EventStaffAccess"("eventId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "CatalogEntry_slug_key" ON "CatalogEntry"("slug");

-- CreateIndex
CREATE INDEX "CatalogEntry_isActive_sortOrder_idx" ON "CatalogEntry"("isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "EventRegistration_receiptNumber_key" ON "EventRegistration"("receiptNumber");

-- CreateIndex
CREATE UNIQUE INDEX "EventRegistration_receiptVerificationCode_key" ON "EventRegistration"("receiptVerificationCode");

-- AddForeignKey
ALTER TABLE "EventStaffAccess" ADD CONSTRAINT "EventStaffAccess_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventStaffAccess" ADD CONSTRAINT "EventStaffAccess_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

