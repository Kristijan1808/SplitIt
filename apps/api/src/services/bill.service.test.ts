import test from "node:test";
import assert from "node:assert/strict";
import { chatGptService } from "../chatgpt.service.js";
import { billService } from "./bill.service.js";
import { subscriptionQuotaService } from "./subscription-quota.service.js";

const request = {
  file: { buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) },
  body: { action: "BILL_IMAGE_PARSE", groupSlug: "test-group" },
};

test("bill parsing reserves and completes the selected subscription action", async () => {
  const originalReserve = subscriptionQuotaService.reserve;
  const originalFinish = subscriptionQuotaService.finish;
  const originalExtract = chatGptService.extractBillItems;
  const completed: boolean[] = [];
  let reservationArgs: unknown[] = [];
  let responseBody: unknown;

  (subscriptionQuotaService as any).reserve = async (...args: unknown[]) => {
    reservationArgs = args;
    return { requestId: "reservation-1" };
  };
  (subscriptionQuotaService as any).finish = async (_reservation: unknown, succeeded: boolean) => {
    completed.push(succeeded);
  };
  (chatGptService as any).extractBillItems = async () => ({
    items: [{ name: "Coffee", price: 2 }],
    incomplete: false,
    unrecognizedItemCount: 0,
  });

  try {
    await billService.parseBill(
      request as any,
      { json(body: unknown) { responseBody = body; return this; } } as any,
      (() => { throw new Error("Unexpected next()"); }) as any,
    );
    assert.deepEqual(reservationArgs, [request, "BILL_IMAGE_PARSE", "test-group"]);
    assert.deepEqual(completed, [true]);
    assert.deepEqual((responseBody as { items: unknown[] }).items, [{ name: "Coffee", price: 2 }]);
  } finally {
    (subscriptionQuotaService as any).reserve = originalReserve;
    (subscriptionQuotaService as any).finish = originalFinish;
    (chatGptService as any).extractBillItems = originalExtract;
  }
});

test("bill parsing stops before AI when no subscription action can be reserved", async () => {
  const originalReserve = subscriptionQuotaService.reserve;
  const originalExtract = chatGptService.extractBillItems;
  const denied = new Error("Subscription required");
  let extractCalled = false;
  let forwarded: unknown;

  (subscriptionQuotaService as any).reserve = async () => { throw denied; };
  (chatGptService as any).extractBillItems = async () => {
    extractCalled = true;
    return { items: [], incomplete: false, unrecognizedItemCount: 0 };
  };

  try {
    await billService.parseBill(
      request as any,
      { json() { throw new Error("Unexpected response"); } } as any,
      (error: unknown) => { forwarded = error; },
    );
    assert.equal(extractCalled, false);
    assert.equal(forwarded, denied);
  } finally {
    (subscriptionQuotaService as any).reserve = originalReserve;
    (chatGptService as any).extractBillItems = originalExtract;
  }
});
