import test from "node:test";
import assert from "node:assert/strict";
import { expenseAllocation } from "./allocation.js";
import { calculateBalances } from "./balance-domain.js";

const people = [{ id: "k1", name: "K1" }, { id: "k2", name: "K2" }];
// K1 platio 4 €, K2 2 €; K1 uzeo stavku od 4,30 €, stavka od 1,70 € čeka podjelu.
const bill = {
  totalAmount: 6,
  payers: [{ personId: "k1", amount: 4 }, { personId: "k2", amount: 2 }],
  shares: [{ personId: "k1", amount: 4.3 }],
  items: [{ price: 4.3, shares: [{ amount: 4.3 }] }, { price: 1.7, shares: [] }],
};

test("nedodijeljeno pokriva višak uplate, ne omjer uplata", () => {
  assert.deepEqual(expenseAllocation(bill).provisionalShares, [{ personId: "k2", amount: 1.7 }]);
  const { balances, settlements } = calculateBalances(people, [bill], []);
  assert.deepEqual(balances.map((b) => [b.id, b.balance]), [["k1", -0.3], ["k2", 0.3]]);
  assert.deepEqual(settlements.map((s) => [s.from, s.to, s.amount]), [["k1", "k2", 0.3]]);
});

test("kad se stavka dodijeli, rezultat je konačan", () => {
  const done = { ...bill, shares: [{ personId: "k1", amount: 4.3 }, { personId: "k2", amount: 1.7 }], items: [{ price: 4.3, shares: [{ amount: 4.3 }] }, { price: 1.7, shares: [{ amount: 1.7 }] }] };
  assert.deepEqual(expenseAllocation(done).provisionalShares, []);
  assert.deepEqual(calculateBalances(people, [done], []).balances.map((b) => b.balance), [-0.3, 0.3]);
});

test("više platitelja s viškom dijeli nedodijeljeno prema višku, do centa", () => {
  const e = {
    totalAmount: 10,
    payers: [{ personId: "k1", amount: 5 }, { personId: "k2", amount: 5 }],
    shares: [{ personId: "k1", amount: 4 }],
    items: [{ price: 4, shares: [{ amount: 4 }] }, { price: 6, shares: [] }],
  };
  const p = expenseAllocation(e).provisionalShares;
  assert.deepEqual(p, [{ personId: "k1", amount: 1 }, { personId: "k2", amount: 5 }]);
  assert.deepEqual(calculateBalances(people, [e], []).balances.map((b) => b.balance), [0, 0]);
});

test("jedan platitelj: nedodijeljeno ostaje njemu, nitko ne duguje za to", () => {
  const e = { totalAmount: 30, payers: [{ personId: "k1", amount: 30 }], shares: [{ personId: "k2", amount: 20 }], items: [{ price: 20, shares: [{ amount: 20 }] }, { price: 10, shares: [] }] };
  assert.deepEqual(calculateBalances(people, [e], []).balances.map((b) => b.balance), [20, -20]);
});

test("ukupni zbroj salda je uvijek nula (zaokruživanje)", () => {
  const e = { totalAmount: 10, payers: [{ personId: "k1", amount: 3.33 }, { personId: "k2", amount: 6.67 }], shares: [{ personId: "k1", amount: 0.01 }], items: [{ price: 0.01, shares: [{ amount: 0.01 }] }, { price: 9.99, shares: [] }] };
  const sum = expenseAllocation(e).provisionalShares.reduce((s, x) => s + Math.round(x.amount * 100), 0);
  assert.equal(sum, 999);
  const b = calculateBalances(people, [e], []).balances;
  assert.equal(Math.round(b.reduce((s, x) => s + x.balance, 0) * 100), 0);
});
