import { describe, expect, it } from "vitest";
import { expenseNet, usedBy } from "./statsMath";
import type { Expense } from "./types";

// Ana platila 30 €: pizzu (20 €) uzeo Ivo, pivo (10 €) još čeka podjelu.
const bill = {
  id: "e", note: "Pizza", totalAmount: 30, createdAt: "2026-12-01T10:00:00Z", allocationComplete: false,
  payers: [{ personId: "ana", amount: 30 }],
  shares: [{ personId: "ivo", amount: 20 }],
  provisionalShares: [{ personId: "ana", amount: 10 }],
  items: [],
} as unknown as Expense;

describe("račun koji čeka podjelu", () => {
  it("u saldo ulazi samo podijeljeni dio, kao na serveru", () => {
    expect(expenseNet(bill, "ana")).toEqual({ net: 20, involved: true });
    expect(expenseNet(bill, "ivo")).toEqual({ net: -20, involved: true });
    expect(expenseNet(bill, "maja")).toEqual({ net: 0, involved: false });
  });
  it("nerazvrstani dio se u statistici vodi kao potrošnja platitelja", () => {
    expect(usedBy(bill, "ana")).toBe(10);
    expect(usedBy(bill, "ivo")).toBe(20);
  });
  it("račun s krivim platiteljima ne ulazi u dugovanja", () => {
    expect(expenseNet({ ...bill, paymentIncomplete: true } as Expense, "ana")).toBeNull();
  });
});

describe("K1 platio 4 €, K2 2 €; K1 uzeo 4,30 €, 1,70 € čeka podjelu", () => {
  const e = {
    id: "k", note: "Račun", totalAmount: 6, createdAt: "2026-12-01T10:00:00Z", allocationComplete: false,
    payers: [{ personId: "k1", amount: 4 }, { personId: "k2", amount: 2 }],
    shares: [{ personId: "k1", amount: 4.3 }],
    provisionalShares: [{ personId: "k2", amount: 1.7 }],
    items: [],
  } as unknown as Expense;
  it("saldo K1 je -0,30 €, K2 +0,30 €", () => {
    expect(expenseNet(e, "k1")?.net).toBe(-0.3);
    expect(expenseNet(e, "k2")?.net).toBe(0.3);
  });
  it("statistika: isto sa i bez podatka sa servera", () => {
    const local = { ...e, provisionalShares: undefined } as Expense;
    expect(usedBy(e, "k1")).toBe(4.3); expect(usedBy(e, "k2")).toBe(1.7);
    expect(usedBy(local, "k1")).toBe(4.3); expect(usedBy(local, "k2")).toBe(1.7);
  });
});
