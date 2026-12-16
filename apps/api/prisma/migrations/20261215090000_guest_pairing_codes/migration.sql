CREATE TABLE "guest_pairing_codes" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "personId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "encryptedToken" TEXT NOT NULL,
    "iv" TEXT NOT NULL,
    "tag" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "guest_pairing_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "guest_pairing_codes_codeHash_key" ON "guest_pairing_codes"("codeHash");
CREATE INDEX "guest_pairing_codes_groupId_personId_idx" ON "guest_pairing_codes"("groupId", "personId");
CREATE INDEX "guest_pairing_codes_expiresAt_idx" ON "guest_pairing_codes"("expiresAt");

ALTER TABLE "guest_pairing_codes" ADD CONSTRAINT "guest_pairing_codes_groupId_fkey"
FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "guest_pairing_codes" ADD CONSTRAINT "guest_pairing_codes_personId_fkey"
FOREIGN KEY ("personId") REFERENCES "people"("id") ON DELETE CASCADE ON UPDATE CASCADE;
