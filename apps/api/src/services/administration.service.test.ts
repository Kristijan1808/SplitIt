import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../core.js";
import { administrationRouter } from "../routes/administration.routes.js";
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

test("user and group administration lists use cursors and select only safe fields", async () => {
  const originalUserFindMany = prisma.user.findMany;
  const originalGroupFindMany = prisma.group.findMany;
  const service = new AdministrationService();
  const userArgs: any[] = [];
  const groupArgs: any[] = [];
  const makeResponse = () => {
    const result: { body: any } = { body: undefined };
    const res = {
      json(body: unknown) {
        result.body = body;
        return this;
      },
    } as any;
    return { result, res };
  };

  (prisma.user as any).findMany = async (args: unknown) => {
    userArgs.push(args);
    return [{ id: "user-1" }, { id: "user-2" }];
  };
  (prisma.group as any).findMany = async (args: unknown) => {
    groupArgs.push(args);
    return [{ id: "group-1" }, { id: "group-2" }];
  };

  try {
    const users = makeResponse();
    await service.searchUsers(
      { query: { q: "admin", limit: "1", cursor: "user-0" } } as any,
      users.res,
      (() => { throw new Error("Unexpected next()"); }) as any,
    );
    assert.equal(users.result.body.nextCursor, "user-1");
    assert.equal(userArgs[0].take, 2);
    assert.deepEqual(userArgs[0].cursor, { id: "user-0" });
    assert.equal(userArgs[0].skip, 1);
    assert.equal("passwordHash" in userArgs[0].select, false);

    const groups = makeResponse();
    await service.searchGroups(
      { query: { q: "family", limit: "1", cursor: "group-0" } } as any,
      groups.res,
      (() => { throw new Error("Unexpected next()"); }) as any,
    );
    assert.equal(groups.result.body.nextCursor, "group-1");
    assert.equal(groupArgs[0].take, 2);
    assert.deepEqual(groupArgs[0].cursor, { id: "group-0" });
    assert.equal(groupArgs[0].skip, 1);
    assert.deepEqual(Object.keys(groupArgs[0].select).sort(), [
      "accessType", "archived", "createdAt", "id", "locked", "name", "owner", "slug",
    ]);
  } finally {
    (prisma.user as any).findMany = originalUserFindMany;
    (prisma.group as any).findMany = originalGroupFindMany;
  }
});

test("administration API registers only read-only routes", () => {
  const methods = (administrationRouter as any).stack
    .filter((layer: any) => layer.route)
    .flatMap((layer: any) => Object.keys(layer.route.methods));
  assert.ok(methods.length > 0);
  assert.ok(methods.every((method: string) => method === "get"));
});
