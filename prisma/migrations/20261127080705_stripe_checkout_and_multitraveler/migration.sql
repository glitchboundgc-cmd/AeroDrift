-- AlterTable
ALTER TABLE "Booking" ADD COLUMN "paymentReference" TEXT;
ALTER TABLE "Booking" ADD COLUMN "paymentStatus" TEXT;

-- CreateTable
CREATE TABLE "CheckoutPayment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "reference" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'stripe',
    "amount" REAL NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" TEXT NOT NULL DEFAULT 'pending',
    "stripeSessionId" TEXT,
    "draftJson" TEXT NOT NULL,
    "orderId" TEXT,
    "bookingReference" TEXT,
    "error" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "CheckoutPayment_reference_key" ON "CheckoutPayment"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "CheckoutPayment_stripeSessionId_key" ON "CheckoutPayment"("stripeSessionId");

-- CreateIndex
CREATE INDEX "CheckoutPayment_status_idx" ON "CheckoutPayment"("status");
