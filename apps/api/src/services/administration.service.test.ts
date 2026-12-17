import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../core.js";
import { administrationRouter } from "../routes/administration.routes.js";
import { AdministrationService } from "./administration.service.js";

test("offer creation saves its initial price and selected capabilities atomically", async () => {
  const originalTransaction = prisma.$transaction;
  const audits: Array<{ data: Record<string, unknown> }> = [];
  let createdOfferData: Record<string, unknown> | undefined;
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
      create: async (args: { data: Record<string, unknown> }) => {
        createdOfferData = args.data;
        return { id: "offer-id", ...args.data };
      },
    },
    subscriptionAuditLog: {
      create: async (args: { data: Record<string, unknown> }) => { audits.push(args); return args; },
    },
  });

  try {
    await service.createOffer(
      {
        body: {
          key: "receipt-pro",
          name: "offerReceiptProName",
          description: "offerReceiptProDescription",
          scope: "USER",
          price: { amount: 5, currency: "EUR", durationDays: 30 },
          capabilities: [{
            action: "BILL_IMAGE_PARSE",
            dailyLimit: 10,
            weeklyLimit: 30,
            monthlyLimit: null,
          }],
        },
      } as any,
      res,
      (() => { throw new Error("Unexpected next()"); }) as any,
    );
    assert.equal(result.statusCode, 201);
    assert.deepEqual(createdOfferData, {
      key: "receipt-pro",
      name: "offerReceiptProName",
      description: "offerReceiptProDescription",
      scope: "USER",
      createdByUserId: "admin-id",
      prices: {
        create: {
          amount: 5,
          currency: "EUR",
          durationDays: 30,
          createdByUserId: "admin-id",
        },
      },
      capabilities: {
        create: [{
          action: "BILL_IMAGE_PARSE",
          dailyLimit: 10,
          weeklyLimit: 30,
          monthlyLimit: null,
        }],
      },
    });
    assert.deepEqual(audits.map((entry) => entry.data.action), ["OFFER_CREATED"]);
  } finally {
    (prisma as any).$transaction = originalTransaction;
  }
});

test("user and group administration lists use cursors and select only safe fields", async () => {
  const originalUserFindMany = prisma.user.findMany;
  const originalGroupFindMany = prisma.group.findMany;
  const originalExpenseGroupBy = prisma.expense.groupBy;
  const service = new AdministrationService();
  const userArgs: any[] = [];
  const groupArgs: any[] = [];
  const expenseArgs: any[] = [];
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
    return [
      { id: "user-1", userSubscriptions: [{ id: "subscription-1", status: "ACTIVE" }] },
      { id: "user-2", userSubscriptions: [] },
    ];
  };
  (prisma.group as any).findMany = async (args: unknown) => {
    groupArgs.push(args);
    return [
      { id: "group-1", currency: "EUR", people: [{ id: "person-1", name: "Ana", inactive: false }] },
      { id: "group-2", currency: "USD", people: [] },
      { id: "group-3", currency: "EUR", people: [] },
    ];
  };
  (prisma.expense as any).groupBy = async (args: unknown) => {
    expenseArgs.push(args);
    return [{ groupId: "group-1", _sum: { totalAmount: { toString: () => "42.50" } } }];
  };

  try {
    const users = makeResponse();
    await service.searchUsers(
      { query: { q: "admin", limit: "1", cursor: "user-0" } } as any,
      users.res,
      (() => { throw new Error("Unexpected next()"); }) as any,
    );
    assert.equal(users.result.body.nextCursor, "user-1");
    assert.deepEqual(users.result.body.users[0].subscriptions, [{ id: "subscription-1", status: "ACTIVE" }]);
    assert.equal("userSubscriptions" in users.result.body.users[0], false);
    assert.ok(userArgs[0].select.userSubscriptions);
    assert.equal(userArgs[0].take, 2);
    assert.deepEqual(userArgs[0].cursor, { id: "user-0" });
    assert.equal(userArgs[0].skip, 1);
    assert.equal("passwordHash" in userArgs[0].select, false);

    const groups = makeResponse();
    await service.searchGroups(
      { query: { q: "family", limit: "2", cursor: "group-0" } } as any,
      groups.res,
      (() => { throw new Error("Unexpected next()"); }) as any,
    );
    assert.equal(groups.result.body.nextCursor, "group-2");
    assert.deepEqual(groups.result.body.groups[0].people, [{ id: "person-1", name: "Ana", inactive: false }]);
    assert.deepEqual(groups.result.body.groups[0].expenseTotal, { amount: 42.5, currency: "EUR" });
    assert.deepEqual(groups.result.body.groups[1].expenseTotal, { amount: 0, currency: "USD" });
    assert.equal(groupArgs[0].take, 3);
    assert.deepEqual(groupArgs[0].cursor, { id: "group-0" });
    assert.equal(groupArgs[0].skip, 1);
    assert.deepEqual(expenseArgs[0].where, { groupId: { in: ["group-1", "group-2"] }, deletedAt: null });
    assert.ok(groupArgs[0].select.people);
    assert.deepEqual(Object.keys(groupArgs[0].select).sort(), [
      "accessType", "archived", "createdAt", "currency", "id", "locked", "name", "owner", "people", "slug",
    ]);
  } finally {
    (prisma.user as any).findMany = originalUserFindMany;
    (prisma.group as any).findMany = originalGroupFindMany;
    (prisma.expense as any).groupBy = originalExpenseGroupBy;
  }
});

test("administration API exposes offer creation and subscription grant/revoke but no editing routes", () => {
  const routes = (administrationRouter as any).stack
    .filter((layer: any) => layer.route)
    .map((layer: any) => ({
      path: layer.route.path,
      methods: Object.keys(layer.route.methods).sort(),
    }));
  assert.ok(routes.some((route: any) => route.path === "/offers" && route.methods.includes("get")));
  assert.ok(routes.some((route: any) => route.path === "/offers" && route.methods.includes("post")));
  assert.ok(routes.some((route: any) => route.path === "/subscriptions" && route.methods.includes("get")));
  assert.ok(routes.some((route: any) => route.path === "/subscriptions" && route.methods.includes("post")));
  assert.ok(routes.some((route: any) => route.path === "/subscriptions/:subscriptionId" && route.methods.includes("delete")));
  assert.ok(routes.every((route: any) => route.methods.every((method: string) => !["patch", "put"].includes(method))));
  assert.ok(routes.every((route: any) => !route.methods.includes("delete") || route.path === "/subscriptions/:subscriptionId"));
});
