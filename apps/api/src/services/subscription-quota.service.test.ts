import test from "node:test";
import assert from "node:assert/strict";
import { getQuotaWindowStarts, hasQuotaForCandidate } from "./subscription-quota.service.js";

test("quota windows use UTC days, Monday-based weeks, and calendar months", () => {
  const windows = getQuotaWindowStarts(new Date("2024-02-07T18:45:00.000Z"));
  assert.equal(windows.daily.toISOString(), "2024-02-07T00:00:00.000Z");
  assert.equal(windows.weekly.toISOString(), "2024-02-05T00:00:00.000Z");
  assert.equal(windows.monthly.toISOString(), "2024-02-01T00:00:00.000Z");
});

test("concurrent pending requests consume a limited slot before completion", () => {
  const limits = { dailyLimit: 3, weeklyLimit: 8, monthlyLimit: 20 };
  const counts = { daily: 2, weekly: 4, monthly: 9 };
  assert.equal(hasQuotaForCandidate(limits, counts, { daily: 0, weekly: 2, monthly: 2 }), true);
  assert.equal(hasQuotaForCandidate(limits, counts, { daily: 1, weekly: 2, monthly: 2 }), false);
});

test("null limits allow unlimited requests", () => {
  assert.equal(
    hasQuotaForCandidate(
      { dailyLimit: null, weeklyLimit: null, monthlyLimit: null },
      { daily: 10_000, weekly: 10_000, monthly: 10_000 },
      { daily: 50, weekly: 50, monthly: 50 },
    ),
    true,
  );
});
