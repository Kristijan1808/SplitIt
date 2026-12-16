CREATE TYPE "SubscriptionAction" AS ENUM ('BILL_IMAGE_PARSE');
CREATE TYPE "SubscriptionActionRequestStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED');

CREATE TABLE "subscription_offer_capabilities" (
    "offerId" TEXT NOT NULL,
    "action" "SubscriptionAction" NOT NULL,
    "dailyLimit" INTEGER,
    "weeklyLimit" INTEGER,
    "monthlyLimit" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "subscription_offer_capabilities_pkey" PRIMARY KEY ("offerId", "action"),
    CONSTRAINT "subscription_offer_capabilities_limits_nonnegative"
        CHECK (("dailyLimit" IS NULL OR "dailyLimit" >= 0)
            AND ("weeklyLimit" IS NULL OR "weeklyLimit" >= 0)
            AND ("monthlyLimit" IS NULL OR "monthlyLimit" >= 0))
);

CREATE TABLE "subscription_action_counters" (
    "id" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "action" "SubscriptionAction" NOT NULL,
    "totalRequests" INTEGER NOT NULL DEFAULT 0,
    "dailyRequests" INTEGER NOT NULL DEFAULT 0,
    "weeklyRequests" INTEGER NOT NULL DEFAULT 0,
    "monthlyRequests" INTEGER NOT NULL DEFAULT 0,
    "pendingRequests" INTEGER NOT NULL DEFAULT 0,
    "dailyWindowStart" TIMESTAMP(3) NOT NULL,
    "weeklyWindowStart" TIMESTAMP(3) NOT NULL,
    "monthlyWindowStart" TIMESTAMP(3) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "subscription_action_counters_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscription_action_counters_nonnegative"
        CHECK ("totalRequests" >= 0 AND "dailyRequests" >= 0 AND "weeklyRequests" >= 0
            AND "monthlyRequests" >= 0 AND "pendingRequests" >= 0)
);

CREATE TABLE "subscription_action_requests" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "subscriptionId" TEXT NOT NULL,
    "counterId" TEXT NOT NULL,
    "action" "SubscriptionAction" NOT NULL,
    "actorUserId" TEXT,
    "groupId" TEXT NOT NULL,
    "status" "SubscriptionActionRequestStatus" NOT NULL DEFAULT 'PENDING',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leaseExpiresAt" TIMESTAMP(3) NOT NULL,
    "finishedAt" TIMESTAMP(3),
    CONSTRAINT "subscription_action_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "subscription_action_requests_lease_valid" CHECK ("leaseExpiresAt" > "startedAt")
);

CREATE UNIQUE INDEX "subscription_action_counters_subscriptionId_action_key"
    ON "subscription_action_counters"("subscriptionId", "action");
CREATE UNIQUE INDEX "subscription_action_requests_requestId_key"
    ON "subscription_action_requests"("requestId");
CREATE INDEX "subscription_action_requests_subscriptionId_action_status_leaseExpiresAt_idx"
    ON "subscription_action_requests"("subscriptionId", "action", "status", "leaseExpiresAt");
CREATE INDEX "subscription_action_requests_groupId_action_startedAt_idx"
    ON "subscription_action_requests"("groupId", "action", "startedAt");
CREATE INDEX "subscription_action_requests_actorUserId_action_startedAt_idx"
    ON "subscription_action_requests"("actorUserId", "action", "startedAt");

ALTER TABLE "subscription_offer_capabilities"
    ADD CONSTRAINT "subscription_offer_capabilities_offerId_fkey"
    FOREIGN KEY ("offerId") REFERENCES "subscription_offers"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subscription_action_counters"
    ADD CONSTRAINT "subscription_action_counters_subscriptionId_fkey"
    FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subscription_action_requests"
    ADD CONSTRAINT "subscription_action_requests_subscriptionId_fkey"
    FOREIGN KEY ("subscriptionId") REFERENCES "subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subscription_action_requests"
    ADD CONSTRAINT "subscription_action_requests_counterId_fkey"
    FOREIGN KEY ("counterId") REFERENCES "subscription_action_counters"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "subscription_action_requests"
    ADD CONSTRAINT "subscription_action_requests_actorUserId_fkey"
    FOREIGN KEY ("actorUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "subscription_action_requests"
    ADD CONSTRAINT "subscription_action_requests_groupId_fkey"
    FOREIGN KEY ("groupId") REFERENCES "groups"("id") ON DELETE CASCADE ON UPDATE CASCADE;
