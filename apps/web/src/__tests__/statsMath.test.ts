import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { inPeriod, paidBy, usedBy, ym } from "../statsMath";
import * as expo from "../../../../SplitIt-mobile/mobile/src/statsMath";
import type { Expense } from "../types";

const expense = (over: Partial<Expense> & Record<string, unknown>): Expense =>
  ({ id: "e", totalAmount: 30, createdAt: new Date().toISOString(), billDate: null, payers: [], shares: [], items: [], ...over }) as unknown as Expense;

describe("statistika: platio / potrošio", () => {
  it("jednaka podjela: svatko je potrošio svoj udio, platio onaj tko je platio", () => {
    const e = expense({ payers: [{ personId: "a", amount: 30 }], shares: [{ personId: "a", amount: 10 }, { personId: "b", amount: 10 }, { personId: "c", amount: 10 }] });
    expect(paidBy(e, "a")).toBe(30);
    expect(paidBy(e, "b")).toBe(0);
    expect(usedBy(e, "a")).toBe(10);
    expect(usedBy(e, "b")).toBe(10);
  });

  it("nerazvrstane stavke privremeno ostaju platiteljima, razmjerno uplati (kao u saldu)", () => {
    // 30 € račun, razvrstano samo 10 € (b); 20 € ostaje platiteljima a (20 €) i c (10 €) u omjeru 2:1
    const e = expense({ payers: [{ personId: "a", amount: 20 }, { personId: "c", amount: 10 }], shares: [{ personId: "b", amount: 10 }] });
    expect(usedBy(e, "b")).toBe(10);
    expect(usedBy(e, "a")).toBeCloseTo(13.33, 2);
    expect(usedBy(e, "c")).toBeCloseTo(6.67, 2);
    const total = ["a", "b", "c"].reduce((s, id) => s + usedBy(e, id), 0);
    expect(total).toBeCloseTo(30, 6);
  });

  it("iznosi kao tekst (Decimal s API-ja) računaju se u centima bez grešaka zaokruživanja", () => {
    const e = expense({ totalAmount: "0.3", payers: [{ personId: "a", amount: "0.3" }], shares: [{ personId: "a", amount: "0.1" }, { personId: "b", amount: "0.2" }] });
    expect(usedBy(e, "a")).toBe(0.1);
    expect(usedBy(e, "b")).toBe(0.2);
  });
});

describe("statistika: razdoblja", () => {
  const monthsAgo = (n: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return d.toISOString(); };
  it("ovaj mjesec / zadnja 3 mjeseca / sve", () => {
    const now = expense({ billDate: monthsAgo(0) }), two = expense({ billDate: monthsAgo(2) }), four = expense({ billDate: monthsAgo(4) });
    expect([now, two, four].map((e) => inPeriod(e, "month"))).toEqual([true, false, false]);
    expect([now, two, four].map((e) => inPeriod(e, "q"))).toEqual([true, true, false]);
    expect([now, two, four].every((e) => inPeriod(e, "all"))).toBe(true);
  });
  it("datum računa ima prednost pred datumom unosa", () => {
    const e = expense({ createdAt: new Date().toISOString(), billDate: monthsAgo(5) });
    expect(inPeriod(e, "month")).toBe(false);
  });
  it("prijelaz godine", () => {
    expect(ym(new Date(2026, 0, 5)) - ym(new Date(2025, 11, 31))).toBe(1);
  });
});

describe("web i Expo računaju isto", () => {
  it("statsMath.ts je ista datoteka u obje aplikacije", () => {
    const body = (p: string) => readFileSync(fileURLToPath(new URL(p, import.meta.url)), "utf8").split("\n").slice(1).join("\n");
    expect(body("../statsMath.ts")).toBe(body("../../../../SplitIt-mobile/mobile/src/statsMath.ts"));
  });
  it("isti rezultati na istim podacima", () => {
    const e = expense({ payers: [{ personId: "a", amount: 25 }, { personId: "b", amount: 5 }], shares: [{ personId: "c", amount: 12.5 }] });
    for (const id of ["a", "b", "c"]) {
      expect(expo.usedBy(e as never, id)).toBe(usedBy(e, id));
      expect(expo.paidBy(e as never, id)).toBe(paidBy(e, id));
    }
  });
});
