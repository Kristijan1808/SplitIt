import test from "node:test";
import assert from "node:assert/strict";
import { validateScannedBill } from "./bill-scan.js";

const receipt = () => ({
  items: [
    { name: "BIJELA KAVA", unitPrice: 2.4, quantity: 1, lineTotal: 2.4 },
    { name: "NESCAFE", unitPrice: 2.5, quantity: 2, lineTotal: 5 },
    { name: "KAVA S MLIJEKOM", unitPrice: 2, quantity: 1, lineTotal: 2 },
  ],
  receiptTotal: 9.4,
  hasUnreadableItems: false,
  unreadableItemCount: 0,
});
test("receipt preserves two Nescafes and the 9.40 total", () => {
  const result = validateScannedBill(receipt());
  assert.deepEqual(result.items[1], { name: "NESCAFE", quantity: 2, unitPrice: 2.5, price: 5 });
  assert.equal(result.items.reduce((sum, item) => sum + Math.round(item.price * 100), 0), 940);
});
test("keeps other readable items when a row's quantity and total disagree", () => {
  const input = receipt(); input.items[1].quantity = 1;
  const result = validateScannedBill(input);
  assert.equal(result.items.length, 2);
  assert.equal(result.incomplete, true);
});
test("marks a total mismatch as incomplete but keeps validated lines", () => {
  const input = receipt(); input.items[1].quantity = 1; input.items[1].lineTotal = 2.5;
  const result = validateScannedBill(input);
  assert.equal(result.items.length, 3);
  assert.equal(result.incomplete, true);
});
test("returns readable lines and missing-item count when OCR reports unreadable rows", () => {
  const result = validateScannedBill({ ...receipt(), hasUnreadableItems: true, unreadableItemCount: 2 });
  assert.equal(result.items.length, 3);
  assert.equal(result.incomplete, true);
  assert.equal(result.unrecognizedItemCount, 2);
});
test("skips rows with missing values and fractional whole-item quantities", () => {
  for (const value of [null, 0, 1.5, 1000]) {
    const input = receipt();
    const result = validateScannedBill({ ...input, items: [{ ...input.items[0], quantity: value }] });
    assert.equal(result.items.length, 0);
    assert.equal(result.incomplete, true);
  }
});
test("cent arithmetic avoids floating point errors and keeps separate rows", () => {
  const item = { name: "A", unitPrice: 0.1, quantity: 3, lineTotal: 0.3 };
  assert.equal(validateScannedBill({ items: [item, item], receiptTotal: 0.6, hasUnreadableItems: false, unreadableItemCount: 0 }).items.length, 2);
});
test("unreadable receipt total does not invent a grand total", () => {
  assert.equal(validateScannedBill({ ...receipt(), receiptTotal: null }).items.length, 3);
});

// Tommy, 30.11.: čajna kobasica 0,060 kg × 18,99 €/kg = 1,14 €, ukupno 6,30 €.
const tommy = () => ({
  items: [
    { name: "JOGURT 2,8% 2", quantity: 1, unitPrice: 0.49, lineTotal: 0.49 },
    { name: "NAMAZ MLIJ.ORG", quantity: 1, unitPrice: 1.99, lineTotal: 1.99 },
    { name: "NAPITAK ENE. H", quantity: 1, unitPrice: 1.79, lineTotal: 1.79 },
    { name: "ČAJNA KOBASIC", quantity: 0.06, unitPrice: 18.99, lineTotal: 1.14 },
    { name: "PECIVO PEREC 1", quantity: 1, unitPrice: 0.89, lineTotal: 0.89 },
  ],
  receiptTotal: 6.3,
  hasUnreadableItems: false,
  unreadableItemCount: 0,
});

test("vagana stavka (decimalna količina) postaje jedna stavka s iznosom retka", () => {
  const items = validateScannedBill(tommy()).items;
  assert.deepEqual(items[3], { name: "ČAJNA KOBASIC · 0,060 × 18,99", quantity: 1, unitPrice: 1.14, price: 1.14 });
  assert.equal(items.reduce((s, i) => s + Math.round(i.price * 100), 0), 630);
});

test("vagana stavka: 1 cent zaokruživanja je dopušten, više nije", () => {
  const weighed = (lineTotal: number) => ({ ...tommy(), receiptTotal: null, items: [{ name: "SIR", quantity: 0.255, unitPrice: 9.99, lineTotal }] });
  assert.equal(validateScannedBill(weighed(2.55)).items[0].price, 2.55); // 2,54745
  assert.equal(validateScannedBill(weighed(2.54)).items[0].price, 2.54);
  assert.equal(validateScannedBill(weighed(2.57)).items.length, 0);
});

test("decimalna količina i dalje mora imati smislen iznos", () => {
  for (const quantity of [-0.5, 1000.5, Number.NaN]) {
    assert.equal(validateScannedBill({ ...tommy(), receiptTotal: null, items: [{ name: "X", quantity, unitPrice: 2, lineTotal: 1 }] }).items.length, 0);
  }
  assert.equal(validateScannedBill({ ...tommy(), receiptTotal: null, items: [{ name: "X", quantity: 0.5, unitPrice: 0, lineTotal: 0 }] }).items.length, 0);
});

test("1.000 je cijeli broj: normalna stavka s količinom 1", () => {
  assert.deepEqual(validateScannedBill({ ...tommy(), receiptTotal: null, items: [{ name: "PECIVO", quantity: 1.0, unitPrice: 0.89, lineTotal: 0.89 }] }).items[0], { name: "PECIVO", quantity: 1, unitPrice: 0.89, price: 0.89 });
});

test("valuta računa: oznaka, simbol ili riječ postaju ISO oznaka; nesigurno je null", async () => {
  const { cleanCurrency } = await import("./bill-scan.js");
  const cases: [string | null, string | null][] = [["EUR", "EUR"], ["eur", "EUR"], ["€", "EUR"], ["Ft", "HUF"], ["Kč", "CZK"], ["zł", "PLN"], ["din.", "RSD"], ["KM", "BAM"], ["$", "USD"], ["£", "GBP"], ["kn", "HRK"], [null, null], ["", null], ["eura", null], ["??", null]];
  for (const [input, out] of cases) assert.equal(cleanCurrency(input), out, String(input));
});
