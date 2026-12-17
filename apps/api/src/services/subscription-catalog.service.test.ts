import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../core.js";
import { subscriptionCatalogService } from "./subscription-catalog.service.js";

test("public catalog selects only active offers with active prices and exposes display data", async () => {
  const originalFindMany = prisma.subscriptionOffer.findMany;
  let query: any;
  (prisma.subscriptionOffer as any).findMany = async (args: unknown) => {
    query = args;
    return [{ id: "offer-1", name: "offerNameKey", description: "offerDescriptionKey", scope: "GROUP" }];
  };

  try {
    const offers = await subscriptionCatalogService.listActiveOffers();
    assert.equal(offers.length, 1);
    assert.deepEqual(query.where, { active: true, prices: { some: { active: true } } });
    assert.deepEqual(query.select.prices.where, { active: true });
    assert.ok(query.select.capabilities);
    assert.equal("createdBy" in query.select, false);
  } finally {
    (prisma.subscriptionOffer as any).findMany = originalFindMany;
  }
});
