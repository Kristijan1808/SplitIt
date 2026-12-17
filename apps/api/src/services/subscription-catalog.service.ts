import { prisma } from "../core.js";

export class SubscriptionCatalogService {
  listActiveOffers = async () => prisma.subscriptionOffer.findMany({
    where: {
      active: true,
      prices: { some: { active: true } },
    },
    select: {
      id: true,
      key: true,
      name: true,
      description: true,
      scope: true,
      prices: {
        where: { active: true },
        orderBy: [{ durationDays: "asc" }, { currency: "asc" }],
        select: { id: true, amount: true, currency: true, durationDays: true },
      },
      capabilities: {
        select: {
          action: true,
          dailyLimit: true,
          weeklyLimit: true,
          monthlyLimit: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
}

export const subscriptionCatalogService = new SubscriptionCatalogService();
