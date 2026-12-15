import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { currencySections } from "../src/currencyOrder.mjs";

const all = ["EUR", "USD", "HUF", "GBP"].map((code) => ({ code, name: code }));

test("moje valute gore, ostale iza 'Prikaži sve'; osnovna valuta uvijek", () => {
  const s = currencySections(all, { preferred: ["HUF"], recent: [], always: ["EUR"], query: "", showAll: false });
  assert.deepEqual(s.mine.map((c) => c.code), ["HUF", "EUR"]);
  assert.equal(s.hidden, 2);
});

test("web i Expo slažu valute istom logikom", () => {
  const body = (src) => src.slice(src.indexOf("const byCode"), src.indexOf("/** Zadnje")).replace(/: [A-Za-z]+Row\b|: c is string|: string|: \{ code: string \}/g, "").replace(/[()\s]/g, "");
  const web = readFileSync(new URL("../../../apps/web/src/currencyOrder.ts", import.meta.url), "utf8");
  const expo = readFileSync(new URL("../src/currencyOrder.mjs", import.meta.url), "utf8");
  assert.equal(body(expo), body(web));
});
