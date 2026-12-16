import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../core.js";
import { AdministrationService } from "./administration.service.js";

test("price updates deactivate the previous matching price, create a version and audit both changes", async () => {
  const originalTransaction = prisma.$transaction;
  const audits: Array<{ data: Record<string, unknown> }> = [];
  let updatedWhere: unknown;
  let createdPriceData: Record<string, unknown> | undefined;
  const service = new AdministrationService();
  const result: { statusCode: number; body: any } = { statusCode: 200, body: undefined };
  const res = {
    locals: { adminUserId: "admin-id" },
    status(code: number) {
      result.statusCode = code;
      return this;
    },
    json(body: unknown) {
      result.body = body;
      return this;
    },
  } as any;

  (prisma as any).$transaction = async (operation: (tx: any) => Promise<unknown>) => operation({
    subscriptionOffer: {
      findUnique: async () => ({ id: "offer-id", active: true }),
    },
    subscriptionPrice: {
      findMany: async () => [{
        id: "old-price",
        amount: { toString: () => "4.00" },
        currency: "EUR",
        durationDays: 30,
      }],
      updateMany: async (args: { where: unknown }) => { updatedWhere = args.where; return { count: 1 }; },
      create: async (args: { data: Record<string, unknown> }) => {
        createdPriceData = args.data;
        return { id: "new-price", ...args.data };
      },
    },
    subscriptionAuditLog: {
      create: async (args: { data: Record<string, unknown> }) => { audits.push(args); return args; },
    },
  });

  try {
    await service.createPriceVersion(
      { params: { offerId: "offer-id" }, body: { amount: 5, currency: "EUR", durationDays: 30 } } as any,
      res,
      (() => { throw new Error("Unexpected next()"); }) as any,
    );
    assert.equal(result.statusCode, 201);
    assert.deepEqual(updatedWhere, { id: { in: ["old-price"] } });
    assert.deepEqual(createdPriceData, {
      amount: 5,
      currency: "EUR",
      durationDays: 30,
      offerId: "offer-id",
      createdByUserId: "admin-id",
    });
    assert.deepEqual(audits.map((entry) => entry.data.action), ["PRICE_DEACTIVATED", "PRICE_CREATED"]);
    assert.equal((audits[0].data.details as { replacedByPriceId: string }).replacedByPriceId, "new-price");
    assert.deepEqual((audits[1].data.details as { replacedPriceIds: string[] }).replacedPriceIds, ["old-price"]);
  } finally {
    (prisma as any).$transaction = originalTransaction;
  }
});
