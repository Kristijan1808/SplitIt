import { describe, expect, it } from "vitest";
import { currencySections, withRecent } from "./currencyOrder";

const all = ["EUR", "USD", "HUF", "GBP", "CHF", "CZK", "JPY"].map((code) => ({ code, name: code + " name" }));
const codes = (r: { code: string }[]) => r.map((c) => c.code);

describe("odabir valute", () => {
  it("bez mojih i zadnjih valuta: sve valute, odabrana gore", () => {
    const s = currencySections(all, { preferred: [], recent: [], always: ["EUR"], query: "", showAll: false });
    expect(codes(s.mine)).toEqual(["EUR"]);
    expect(s.rest).toHaveLength(6);
    expect(s.hidden).toBe(0);
  });
  it("moje valute gore, ostale skrivene iza 'Prikaži sve'", () => {
    const s = currencySections(all, { preferred: ["HUF", "EUR"], recent: ["JPY"], always: ["EUR"], query: "", showAll: false });
    expect(codes(s.mine)).toEqual(["HUF", "EUR"]);
    expect(s.rest).toEqual([]);
    expect(s.hidden).toBe(5);
    expect(codes(currencySections(all, { preferred: ["HUF", "EUR"], recent: [], always: [], query: "", showAll: true }).rest)).toEqual(["USD", "GBP", "CHF", "CZK", "JPY"]);
  });
  it("osnovna valuta grupe, valuta računa i prepoznata valuta uvijek se nude", () => {
    const s = currencySections(all, { preferred: ["HUF"], recent: [], always: ["EUR", "CHF", null, undefined], query: "", showAll: false });
    expect(codes(s.mine)).toEqual(["HUF", "EUR", "CHF"]);
  });
  it("bez mojih valuta gore su zadnje korištene (najviše 4)", () => {
    const s = currencySections(all, { preferred: [], recent: ["USD", "GBP", "CHF", "CZK", "JPY"], always: [], query: "", showAll: false });
    expect(codes(s.mine)).toEqual(["USD", "GBP", "CHF", "CZK"]);
    expect(s.hidden).toBe(3);
  });
  it("pretraga traži među svima, po oznaci i nazivu", () => {
    const s = currencySections(all, { preferred: ["HUF"], recent: [], always: [], query: "j", showAll: false });
    expect(codes(s.mine)).toEqual([]);
    expect(codes(s.rest)).toEqual(["JPY"]);
    expect(codes(currencySections(all, { preferred: ["HUF"], recent: [], always: [], query: "huf", showAll: false }).mine)).toEqual(["HUF"]);
  });
  it("valuta koje nema u popisu (npr. stara valuta grupe) i dalje se prikazuje", () => {
    expect(currencySections(all, { preferred: [], recent: [], always: ["HRK"], query: "", showAll: false }).mine).toEqual([{ code: "HRK", name: "HRK" }]);
  });
  it("zadnje korištene: nova ide na početak, bez ponavljanja, najviše 6", () => {
    expect(withRecent(["EUR", "USD"], "USD")).toEqual(["USD", "EUR"]);
    expect(withRecent(["A", "B", "C", "D", "E", "F"], "G")).toEqual(["G", "A", "B", "C", "D", "E"]);
  });
});
