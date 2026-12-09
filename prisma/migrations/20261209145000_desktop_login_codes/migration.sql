CREATE TABLE "DesktopLoginCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DesktopLoginCode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DesktopLoginCode_codeHash_key" ON "DesktopLoginCode"("codeHash");
CREATE INDEX "DesktopLoginCode_userId_idx" ON "DesktopLoginCode"("userId");
CREATE INDEX "DesktopLoginCode_expiresAt_idx" ON "DesktopLoginCode"("expiresAt");

ALTER TABLE "DesktopLoginCode"
ADD CONSTRAINT "DesktopLoginCode_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
