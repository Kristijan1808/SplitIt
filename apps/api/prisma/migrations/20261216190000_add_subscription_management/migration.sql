CREATE TYPE "SubscriptionScope" AS ENUM ('USER', 'GROUP');
CREATE TYPE "SubscriptionStatus" AS ENUM ('ACTIVE', 'REVOKED');
CREATE TYPE "SubscriptionAuditAction" AS ENUM (
    'OFFER_CREATED',
    'OFFER_UPDATED',
    'PRICE_CREATED',
    'PRICE_DEACTIVATED',
    'SUBSCRIPTION_GRANTED',
    'SUBSCRIPTION_REVOKED'
);

ALTER TABLE "users" ADD COLUMN "isAdmin" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "subscription_offers" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "scope" "SubscriptionScope" NOT NULL,
    "description" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "subscription_offers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "subscription_prices" (
    "id" TEXT NOT NULL,
    "offerId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'EUR',
    "durationDays" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "subscription_prices_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscription_prices_amount_positive" CHECK ("amount" >= 0),
    CONSTRAINT "subscription_prices_duration_positive" CHECK ("durationDays" > 0),
    CONSTRAINT "subscription_prices_currency_format" CHECK ("currency" ~ '^[A-Z]{3}$')
);

CREATE TABLE "subscriptions" (
    "id" TEXT NOT NULL,
    "priceId" TEXT NOT NULL,
    "userId" TEXT,
    "groupId" TEXT,
    "createdByUserId" TEXT,
    "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
    "startsAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscriptions_single_target" CHECK (("userId" IS NULL) <> ("groupId" IS NULL)),
    CONSTRAINT "subscriptions_valid_term" CHECK ("expiresAt" > "startsAt")
);

CREATE TABLE "subscription_audit_logs" (
    "id" TEXT NOT NULL,
    "action" "SubscriptionAuditAction" NOT NULL,
    "actorUserId" TEXT,
    "offerId" TEXT,
    "priceId" TEXT,
    "subscriptionId" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "subscription_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "subscription_offers_key_key" ON "subscription_offers"("key");
CREATE INDEX "subscription_prices_offerId_idx" ON "subscription_prices"("offerId");
CREATE UNIQUE INDEX "subscription_prices_one_active_version"
    ON "subscription_prices"("offerId", "durationDays", "currency")
    WHERE "active" = true;
CREATE INDEX "subscriptions_userId_status_startsAt_expiresAt_idx"
    ON "subscriptions"("userId", "status", "startsAt", "expiresAt");
CREATE INDEX "subscriptions_groupId_status_startsAt_expiresAt_idx"
    ON "subscriptions"("groupId", "status", "startsAt", "expiresAt");
CREATE INDEX "subscription_audit_logs_createdAt_idx" ON "subscription_audit_logs"("createdAt");
CREATE INDEX "subscription_audit_logs_offerId_createdAt_idx" ON "subscription_audit_logs"("offerId", "createdAt");
CREATE INDEX "subscription_audit_logs_subscriptionId_createdAt_idx" ON "subscription_audit_logs"("subscriptionId", "createdAt");

ALTER TABLE "subscription_offers"
    ADD CONSTRAINT "subscription_offers_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "subscription_prices"
    ADD CONSTRAINT "subscription_prices_offerId_fkey"
    FOREIGN KEY ("offerId") REFERENCES "subscription_offers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscription_prices"
    ADD CONSTRAINT "subscription_prices_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "subscriptions"
    ADD CONSTRAINT "subscriptions_priceId_fkey"
    FOREIGN KEY ("priceId") REFERENCES "subscription_prices"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "subscriptions"
    ADD CONSTRAINT "subscriptions_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subscriptions"
    ADD CONSTRAINT "subscriptions_groupId_fkey"
    FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subscriptions"
    ADD CONSTRAINT "subscriptions_createdByUserId_fkey"
    FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "subscription_audit_logs"
    ADD CONSTRAINT "subscription_audit_logs_actorUserId_fkey"
    FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "subscription_audit_logs"
    ADD CONSTRAINT "subscription_audit_logs_offerId_fkey"
    FOREIGN KEY ("offerId") REFERENCES "subscription_offers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "subscription_audit_logs"
    ADD CONSTRAINT "subscription_audit_logs_priceId_fkey"
    FOREIGN KEY ("priceId") REFERENCES "subscription_prices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "subscription_audit_logs"
    ADD CONSTRAINT "subscription_audit_logs_subscriptionId_fkey"
    FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
