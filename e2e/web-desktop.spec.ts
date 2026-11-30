import { expect, test } from "@playwright/test";
import { collectErrors, skipWebTours } from "./helpers";

// Sve glavne stranice se otvaraju (svaka je zaseban paket koji se učitava po potrebi) bez grešaka.
test("sve stranice se otvaraju bez grešaka (desktop)", async ({ page, context }) => {
  await skipWebTours(context);
  const noErrors = collectErrors(page);
  for (const [path, text] of [
    ["/", "Ukupni saldo"], ["/login", "Prijava"], ["/new", "Kreiraj grupu"], ["/join", "Pridruži se grupi"],
    ["/my-groups", "Grupe"], ["/activity", "Aktivnost"], ["/settings", "Postavke"], ["/subscriptions", "Odaberite plan"], ["/stats", "Statistika"],
  ] as const) {
    await page.goto(path);
    await expect(page.locator("body")).toContainText(text);
  }
  noErrors();
});

test("tamni način rada se primijeni i zapamti", async ({ page, context }) => {
  await skipWebTours(context);
  await page.goto("/settings");
  await page.getByRole("button", { name: /Tamn/ }).first().click();
  const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const dark = await bg();
  await page.reload();
  expect(await bg()).toBe(dark);
  const [r, g, b] = dark.match(/\d+/g)!.map(Number);
  expect(r + g + b).toBeLessThan(200);
});
