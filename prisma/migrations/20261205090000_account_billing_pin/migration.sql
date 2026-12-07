ALTER TABLE "User" ADD COLUMN "securityPinHash" TEXT;
ALTER TABLE "User" ADD COLUMN "securityPinFailedAttempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "securityPinLockedUntil" DATETIME;
ALTER TABLE "User" ADD COLUMN "securityPinVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "savedBillingAddressEncrypted" TEXT;
ALTER TABLE "User" ADD COLUMN "savedBillingAddressUpdatedAt" DATETIME;
