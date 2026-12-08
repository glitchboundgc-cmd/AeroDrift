/*
  Warnings:

  - You are about to drop the column `emergencyContactName` on the `SavedTraveler` table. All the data in the column will be lost.
  - You are about to drop the column `emergencyContactPhone` on the `SavedTraveler` table. All the data in the column will be lost.
  - You are about to drop the column `medicalInfo` on the `SavedTraveler` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Booking" ADD COLUMN "billingAddressJson" TEXT;
ALTER TABLE "Booking" ADD COLUMN "requirementsJson" TEXT;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_SavedTraveler" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "label" TEXT,
    "title" TEXT NOT NULL,
    "givenName" TEXT NOT NULL,
    "familyName" TEXT NOT NULL,
    "gender" TEXT NOT NULL,
    "dateOfBirth" TEXT NOT NULL,
    "nationality" TEXT NOT NULL DEFAULT '',
    "countryOfResidence" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "passportNumber" TEXT NOT NULL DEFAULT '',
    "passportExpiry" TEXT NOT NULL DEFAULT '',
    "passportIssuingCountry" TEXT NOT NULL DEFAULT '',
    "knownTravelerNumber" TEXT,
    "seatPreference" TEXT NOT NULL DEFAULT 'no-preference',
    "baggagePreference" TEXT NOT NULL DEFAULT 'no-preference',
    "loyaltyProgram" TEXT,
    "loyaltyNumber" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "SavedTraveler_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_SavedTraveler" ("createdAt", "dateOfBirth", "email", "familyName", "gender", "givenName", "id", "isDefault", "label", "phone", "title", "updatedAt", "userId") SELECT "createdAt", "dateOfBirth", "email", "familyName", "gender", "givenName", "id", "isDefault", "label", "phone", "title", "updatedAt", "userId" FROM "SavedTraveler";
DROP TABLE "SavedTraveler";
ALTER TABLE "new_SavedTraveler" RENAME TO "SavedTraveler";
CREATE INDEX "SavedTraveler_userId_idx" ON "SavedTraveler"("userId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
