import { expect, type BrowserContext, type Page } from "@playwright/test";

export const uid = () => Math.random().toString(36).slice(2, 8);

/** Vodiči (coach marks) se preskaču da ne prekrivaju gumbe; jedan test ih provjerava posebno. */
export async function skipWebTours(ctx: BrowserContext) {
  await ctx.addInitScript(() => {
    for (const id of ["home", "todo", "group", "bill", "billItems", "settings"]) localStorage.setItem("splitit:tour:" + id, "1");
    localStorage.setItem("splitit:locale", "hr");
    localStorage.setItem("splitit:guestChosen", "1");
  });
}
export async function skipExpoTours(ctx: BrowserContext) {
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem("e2e")) return;
    for (const id of ["home", "todo", "group", "bill", "billItems", "settings"]) localStorage.setItem("splitit.tour." + id, "true");
    sessionStorage.setItem("e2e", "1");
  });
}

/** Skuplja greške iz konzole i stranice; test na kraju provjeri da ih nema. */
export function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    const text = m.text();
    // Vanjski resursi (fontovi, tečajna lista) mogu biti nedostupni u testnom okruženju.
    if (/Failed to load resource|ERR_|fonts\.g|503/.test(text)) return;
    errors.push(text);
  });
  return () => expect(errors, errors.join("\n")).toEqual([]);
}

/** Lažno čitanje računa: svaki poziv vraća sljedeći račun s popisa (bez stvarnog AI poziva). */
export async function mockBillScans(page: import("@playwright/test").Page, bills: { name: string; price: number; quantity: number }[][], currencies: (string | null)[] = []) {
  let n = 0;
  await page.route("**/ai/parse-bill", (route) => {
    const i = Math.min(n++, bills.length - 1);
    const items = bills[i].map((x) => ({ ...x, unitPrice: x.price / x.quantity }));
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ items, merchant: "Kafić", currency: currencies[i] ?? null }) });
  });
}

/** Popis valuta bez vanjskog servisa tečaja (u testnom okruženju nije dostupan). */
export async function mockCurrencies(page: import("@playwright/test").Page) {
  const list = [["EUR", "Euro"], ["USD", "US Dollar"], ["HUF", "Hungarian Forint"], ["GBP", "British Pound"], ["CHF", "Swiss Franc"], ["CZK", "Czech Koruna"]].map(([code, name]) => ({ code, name }));
  await page.route(/^https?:\/\/[^/]+\/(api\/)?currencies(\?.*)?$/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(list) }));
  await page.route(/\/fx-quote$/, (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: "q", base: "HUF", quote: "EUR", rate: 0.0025, rateDate: "2026-12-03", source: "test", expiresAt: new Date(Date.now() + 600000).toISOString() }) }));
}
/** Mala ispravna PNG slika za odabir datoteke. */
export const tinyPng = { name: "racun.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") };
export const twoRounds = [
  [{ name: "Ožujsko", price: 3, quantity: 1 }, { name: "Heineken", price: 4, quantity: 1 }],
  [{ name: "Ožujsko", price: 6, quantity: 2 }, { name: "Heineken", price: 4, quantity: 1 }],
];
