import { describe, expect, it } from "vitest";
import { mergeScannedItems } from "./billMerge";

const it_ = (name: string, price: string, quantity: string, total: number) => ({ name, price, quantity, originalLineTotal: total });

describe("skeniranje još jednog računa", () => {
  it("iste stavke se zbrajaju (Ožujsko 1+2, Heineken 1+1)", () => {
    const first = mergeScannedItems([], [it_("Ožujsko", "3.00", "1", 3), it_("Heineken", "4.00", "1", 4)]);
    const both = mergeScannedItems(first, [it_("OZUJSKO ", "3.00", "2", 6), it_("Heineken", "4.00", "1", 4)]);
    expect(both.map((i) => [i.name, i.quantity, i.originalLineTotal])).toEqual([["Ožujsko", "3", 9], ["Heineken", "2", 8]]);
  });
  it("nova stavka ili druga cijena dodaje se kao zasebna", () => {
    const out = mergeScannedItems([it_("Pivo", "3.00", "1", 3)], [it_("Pivo", "3.50", "1", 3.5), it_("Sok", "2.00", "1", 2)]);
    expect(out.map((i) => [i.name, i.price, i.quantity])).toEqual([["Pivo", "3.00", "1"], ["Pivo", "3.50", "1"], ["Sok", "2.00", "1"]]);
  });
  it("prazna ručna stavka se uklanja, ručno upisane ostaju", () => {
    const out = mergeScannedItems([it_("", "", "1", 0), { name: "Kava", price: "2,00", quantity: "1" }], [it_("Kava", "2.00", "1", 2)]);
    expect(out.map((i) => [i.name, i.quantity, i.originalLineTotal])).toEqual([["Kava", "2", undefined]]);
  });
  it("brojčana količina i tekstualni ukupni iznos (Expo) ostaju istog tipa; podjela prelazi na komade", () => {
    const out = mergeScannedItems([{ name: "Pivo", price: "3.00", quantity: 1, originalLineTotal: "3.00", splitMode: "shared" as const }], [{ name: "Pivo", price: "3.00", quantity: 2, originalLineTotal: "6.00", splitMode: "units" as const }]);
    expect(out[0]).toMatchObject({ quantity: 3, originalLineTotal: "9.00", splitMode: "units" });
  });
  it("ne mijenja ulazne nizove", () => {
    const a = [it_("Pivo", "3.00", "1", 3)];
    mergeScannedItems(a, [it_("Pivo", "3.00", "1", 3)]);
    expect(a[0].quantity).toBe("1");
  });
});
