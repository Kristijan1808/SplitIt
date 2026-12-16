/*
  Warnings:

  - You are about to drop the `guest_pairing_codes` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropForeignKey
ALTER TABLE "guest_pairing_codes" DROP CONSTRAINT "guest_pairing_codes_groupId_fkey";

-- DropForeignKey
ALTER TABLE "guest_pairing_codes" DROP CONSTRAINT "guest_pairing_codes_personId_fkey";

-- DropTable
DROP TABLE "guest_pairing_codes";

-- RenameIndex
ALTER INDEX "subscription_action_requests_subscriptionId_action_status_lease" RENAME TO "subscription_action_requests_subscriptionId_action_status_l_idx";
