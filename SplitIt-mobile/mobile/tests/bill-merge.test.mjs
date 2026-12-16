import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mergeScannedItems } from "../src/billMerge.mjs";

test("drugi račun: Ožujsko 1+2 = 3 kom. 9 €, Heineken 1+1 = 2 kom. 8 €", () => {
  const scan = (name, price, quantity, total) => ({ key: name + quantity, name, price, quantity, originalLineTotal: total, splitMode: quantity > 1 ? "units" : "shared" });
  const first = mergeScannedItems([{ key: "x", name: "", price: "" }], [scan("Ožujsko", "3.00", 1, "3.00"), scan("Heineken", "4.00", 1, "4.00")]);
  const both = mergeScannedItems(first, [scan("ozujsko", "3.00", 2, "6.00"), scan("Heineken", "4.00", 1, "4.00")]);
  assert.deepEqual(both.map((i) => [i.name, i.quantity, i.originalLineTotal, i.splitMode]), [["Ožujsko", 3, "9.00", "units"], ["Heineken", 2, "8.00", "units"]]);
});

test("druga cijena ili novi naziv: zasebna stavka", () => {
  const out = mergeScannedItems([{ name: "Pivo", price: "3.00", quantity: 1 }], [{ name: "Pivo", price: "3,50", quantity: 1 }, { name: "Sok", price: "2.00", quantity: 1 }]);
  assert.deepEqual(out.map((i) => [i.name, i.price]), [["Pivo", "3.00"], ["Pivo", "3,50"], ["Sok", "2.00"]]);
});

test("web i Expo koriste istu logiku spajanja", () => {
  const body = (src) => src.slice(src.indexOf("for (const s of scanned)"), src.indexOf("return out;")).replace(/ as T\[[^\]]+\]/g, "").replace(/\(|\)/g, "").replace(/\s+/g, "");
  const web = readFileSync(new URL("../../../apps/web/src/billMerge.ts", import.meta.url), "utf8");
  const expo = readFileSync(new URL("../src/billMerge.mjs", import.meta.url), "utf8");
  assert.equal(body(expo), body(web));
});
