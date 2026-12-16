import { expect, test, type Page } from "@playwright/test";
import { collectErrors, mockBillScans, mockCurrencies, skipWebTours, tinyPng, twoRounds, uid } from "./helpers";

// Jedan tijek koji dijeli stanje: vlasnik napravi grupu, gost joj se pridruži.
test.describe.configure({ mode: "serial" });
const shared = { user: "e2e" + uid(), group: "E2E grupa " + uid(), password: "tajna123", code: "", slug: "" };

async function register(page: Page, user: string) {
  await page.goto("/login?mode=register");
  await page.getByLabel("Korisničko ime").fill(user);
  await page.getByLabel("E-pošta").fill(user + "@test.hr");
  await page.getByLabel("Lozinka", { exact: true }).fill("lozinka123");
  await page.getByLabel("Ponovi lozinku").fill("lozinka123");
  await page.locator("form button.zBtn").click();
  await expect(page).toHaveURL(/\/settings$/);
}

test("registracija, nova grupa, račun i statistika", async ({ page, context }) => {
  await skipWebTours(context);
  const noErrors = collectErrors(page);
  await register(page, shared.user);

  await page.goto("/new");
  await page.getByLabel("Naziv grupe").fill(shared.group);
  await page.getByLabel("Lozinka").fill(shared.password);
  await page.getByLabel("Sudionik 1").fill("Ana");
  await page.getByText("Dodaj sudionika").click();
  await page.getByLabel("Sudionik 2").fill("Luka");
  await page.locator("main button[type=submit]").last().click();
  await page.getByText("Otvori grupu").click();
  await expect(page).toHaveURL(/\/g\/[^/?]+/);
  shared.slug = new URL(page.url()).pathname.split("/")[2];

  // vlasnik bira svoje ime
  await page.goto(`/g/${shared.slug}?chooseParticipant=1`);
  await page.locator(".participantsCard").getByRole("button", { name: "Ana" }).click();
  await expect(page.locator(".participantsCard")).toHaveCount(0);
  await expect(page.locator(".zGHead h1")).toHaveText(shared.group);

  // račun jednako podijeljen: 42,60 € → Ani se vraća 21,30 €
  await page.goto(`/g/${shared.slug}/add-expense`);
  await page.locator(".rpTitle input").first().fill("Gorivo");
  await page.locator(".zAmountInput").fill("42.60");
  await page.locator(".zExpPreviewSave").click();
  await expect(page).toHaveURL(new RegExp(`/g/${shared.slug}/?$`));
  await expect(page.getByText("Gorivo").first()).toBeVisible();
  await expect(page.getByText("+21,30 €")).toBeVisible();

  // statistika grupe
  await page.getByRole("link", { name: "Statistika" }).click();
  await expect(page).toHaveURL(/\/stats$/);
  await expect(page.getByText("42,60 €").first()).toBeVisible();

  // kod grupe za gosta
  await page.goto(`/g/${shared.slug}`);
  await page.getByRole("tab", { name: "Sudionici" }).click();
  const body = await page.locator("body").innerText();
  shared.code = body.match(/\b[A-Z0-9]{6}\b/g)?.find((c) => /\d/.test(c) || c.length === 6) ?? "";
  expect(shared.code).toHaveLength(6);
  noErrors();
});

test("gost: pridruživanje kodom i \"Nema me na popisu\"", async ({ page, context }) => {
  await skipWebTours(context);
  const noErrors = collectErrors(page);
  await page.goto("/join");
  await page.getByLabel("Kod grupe").fill(shared.code);
  await page.getByLabel("Lozinka").fill(shared.password);
  await page.locator("main button[type=submit]").last().click();
  const dialog = page.locator(".participantsCard");
  await expect(dialog.getByText("Tko ste vi?")).toBeVisible();
  await dialog.getByText("Nema me na popisu").click();
  await dialog.getByLabel("Tvoje ime").fill("Ana");
  await expect(dialog.getByText("Ime već postoji")).toBeVisible();
  await dialog.getByLabel("Tvoje ime").fill("Gost " + uid());
  await dialog.getByRole("button", { name: "Dodaj me i nastavi" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText(/Tvoj saldo · Gost/)).toBeVisible();
  noErrors();
});

test("kreiraj grupu: poruka o grešci ne sužava polje sudionika", async ({ page, context }) => {
  await skipWebTours(context);
  await page.goto("/new");
  await page.locator("main button[type=submit]").last().click();
  await expect(page.getByText("Ovo polje je obavezno.").first()).toBeVisible();
  const width = await page.getByLabel("Sudionik 1").evaluate((el) => el.getBoundingClientRect().width);
  expect(width).toBeGreaterThan(200);
  await expect(page.getByLabel("Lozinka")).toHaveAttribute("placeholder", "Najmanje 4 znaka");
});

test("istekla prijava: aplikacija odjavi korisnika i to javi", async ({ page, context }) => {
  await skipWebTours(context);
  await context.addInitScript(() => {
    localStorage.setItem("splitit:token", "neispravan.token.x");
    localStorage.setItem("splitit:user", JSON.stringify({ id: "nepostojeci", username: "stari" }));
  });
  await page.goto(`/g/${shared.slug}`);
  await expect(page.getByText("Prijava je istekla. Prijavi se ponovno.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("splitit:token"))).toBeNull();
});

test("vodič se prikaže novom korisniku i može se preskočiti", async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem("splitit:locale", "hr"); localStorage.setItem("splitit:guestChosen", "1"); });
  await page.goto("/");
  await expect(page.locator(".zTourSkip")).toBeVisible();
  await page.locator(".zTourSkip").click();
  await expect(page.locator(".zTourSkip")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("Ukupni saldo")).toBeVisible();
  await expect(page.locator(".zTourSkip")).toHaveCount(0);
});

test("prvo pokretanje: dobrodošlica i kad na uređaju već ima grupa", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("e2e-first")) return;
    localStorage.setItem("splitit:locale", "hr");
    localStorage.setItem("splitit:groups", JSON.stringify([{ slug: "stara-grupa", name: "Stara grupa", code: "ABC123" }]));
    for (const id of ["home", "todo", "group", "bill", "billItems"]) localStorage.setItem("splitit:tour:" + id, "1");
    sessionStorage.setItem("e2e-first", "1");
  });
  await page.goto("/");
  await expect(page).toHaveURL(/\/welcome$/);
  await page.getByRole("button", { name: /Nastavi bez računa/ }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.reload();
  await expect(page).toHaveURL(/\/$/);
});

test("\"+\" otvara i zatvara brzo dodavanje (s animacijom)", async ({ page, context }) => {
  await skipWebTours(context);
  await page.goto("/");
  const fab = page.locator(".dFab");
  await fab.click();
  const dialog = page.getByRole("dialog", { name: "Dodaj trošak" });
  await expect(dialog).toBeVisible();
  await expect(fab).toHaveAttribute("aria-expanded", "true");
  await fab.click();
  await expect(dialog).toHaveCount(0);
});

test("grupa \"samo anonimni\" ostaje na uređaju nakon odjave i ponovne prijave", async ({ page, context }) => {
  await skipWebTours(context);
  const noErrors = collectErrors(page);
  const user = "an" + uid();
  const name = "Uređaj " + uid();
  await register(page, user);
  await page.goto("/new");
  await page.getByLabel("Naziv grupe").fill(name);
  await page.getByLabel("Lozinka").fill("tajna123");
  await page.getByLabel("Sudionik 1").fill("Ana");
  await page.locator("main button[type=submit]").last().click();
  await page.getByText("Otvori grupu").click();
  await expect(page).toHaveURL(/\/g\/[^/?]+/);

  await page.goto("/my-groups");
  await expect(page.locator("main").getByText(name).first()).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Odjava" }).click();
  await page.goto("/my-groups");
  await expect(page.locator("main").getByText(name).first()).toBeVisible();
  await page.reload();
  await expect(page.locator("main").getByText(name).first()).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("Korisničko ime ili e-pošta").fill(user);
  await page.getByLabel("Lozinka", { exact: true }).fill("lozinka123");
  await page.locator("form button.zBtn").click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.goto("/my-groups");
  await expect(page.locator("main").getByText(name).first()).toBeVisible();
  noErrors();
});

test("drugi skenirani račun pridodaje stavke: Ožujsko 1+2, Heineken 1+1", async ({ page, context }) => {
  await skipWebTours(context);
  const noErrors = collectErrors(page);
  await register(page, "sk" + uid());
  await page.goto("/new");
  await page.getByLabel("Naziv grupe").fill("Kafić " + uid());
  await page.getByLabel("Lozinka").fill("tajna123");
  await page.getByLabel("Sudionik 1").fill("Ana");
  await page.locator("main button[type=submit]").last().click();
  await page.getByText("Otvori grupu").click();
  const slug = new URL(page.url()).pathname.split("/")[2];
  await page.goto(`/g/${slug}?chooseParticipant=1`);
  await page.locator(".participantsCard").getByRole("button", { name: "Ana" }).click();

  await mockBillScans(page, twoRounds);
  await page.goto(`/g/${slug}/add-expense`);
  await page.getByRole("radio", { name: /Po stavkama/ }).click();
  await page.locator("#bill-image").setInputFiles(tinyPng);
  await expect(page.getByText("Skenirano računa: 1")).toBeVisible();
  await expect(page.getByText("Skeniraj još jedan")).toBeVisible();
  await page.locator("#bill-image").setInputFiles(tinyPng);
  await expect(page.getByText("Skenirano računa: 2")).toBeVisible();

  const rows = page.locator(".zMineRow");
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(0)).toContainText("Ožujsko");
  await expect(rows.nth(0)).toContainText("3 × 3.00 · 9.00");
  await expect(rows.nth(1)).toContainText("Heineken");
  await expect(rows.nth(1)).toContainText("2 × 4.00 · 8.00");
  await expect(page.locator("main")).toContainText("17,00");
  noErrors();
});

test("moje valute u postavkama i valuta prepoznata na skeniranom računu", async ({ page, context }) => {
  await skipWebTours(context);
  const noErrors = collectErrors(page);
  await mockCurrencies(page);
  await register(page, "va" + uid());

  // Postavke: odaberi HUF i EUR
  await page.getByRole("button", { name: "Odaberi", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Moje valute" });
  await editor.getByRole("checkbox", { name: /^HUF/ }).click();
  await editor.getByRole("checkbox", { name: /^EUR/ }).click();
  await editor.getByRole("button", { name: "Spremi" }).click();
  await expect(editor).toBeHidden();
  await expect(page.getByText("HUF · EUR")).toBeVisible();
  await page.reload();
  await expect(page.getByText("HUF · EUR")).toBeVisible(); // spremljeno na računu

  // Grupa i novi račun
  await page.goto("/new");
  await page.getByLabel("Naziv grupe").fill("Valute " + uid());
  await page.getByLabel("Lozinka").fill("tajna123");
  await page.getByLabel("Sudionik 1").fill("Ana");
  await page.locator("main button[type=submit]").last().click();
  await page.getByText("Otvori grupu").click();
  const slug = new URL(page.url()).pathname.split("/")[2];
  await page.goto(`/g/${slug}?chooseParticipant=1`);
  await page.locator(".participantsCard").getByRole("button", { name: "Ana" }).click();
  await page.goto(`/g/${slug}/add-expense`);

  // Odabir valute: samo moje valute, ostale iza "Prikaži sve"
  await page.getByRole("button", { name: /^Valuta računa: EUR/ }).click();
  const picker = page.getByRole("dialog", { name: "Odaberi valutu" });
  await expect(picker.getByRole("radio")).toHaveCount(2);
  await expect(picker.getByRole("radio", { name: /^USD/ })).toHaveCount(0);
  await picker.getByRole("button", { name: /Prikaži sve valute \(4\)/ }).click();
  await expect(picker.getByRole("radio", { name: /^USD/ })).toBeVisible();
  await picker.getByLabel("Pretraži naziv ili oznaku").fill("swiss");
  await expect(picker.getByRole("radio")).toHaveCount(1);
  await page.keyboard.press("Escape");

  // Skenirani račun u forintama: valuta se sama promijeni, može se poništiti
  await mockBillScans(page, twoRounds, ["HUF", "EUR"]);
  await page.getByRole("radio", { name: /Po stavkama/ }).click();
  await page.locator("#bill-image").setInputFiles(tinyPng);
  await expect(page.getByText("Račun je u valuti HUF — valuta je promijenjena.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Valuta računa: HUF/ })).toBeVisible();

  // Drugi račun u eurima ne spaja se s forintama
  await page.locator("#bill-image").setInputFiles(tinyPng);
  await expect(page.getByText(/Ovaj račun je u valuti EUR, a trošak u HUF/)).toBeVisible();
  await expect(page.getByText("Skenirano računa: 1")).toBeVisible();
  await expect(page.locator(".zMineRow")).toHaveCount(2);
  noErrors();
});

test("vodič za postavke: koraci bez lozinke za korisnika bez računa, ne vraća se nakon 'Gotovo'", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("splitit:locale", "hr"); localStorage.setItem("splitit:guestChosen", "1");
    for (const id of ["home", "todo", "group", "bill", "billItems"]) localStorage.setItem("splitit:tour:" + id, "1");
  });
  await page.goto("/settings");
  const card = page.locator(".zTourCard");
  await expect(card).toContainText("Tvoj račun");
  await expect(card).toContainText(/1 od 5/i);
  const titles = ["Jezik i tema", "Moje valute", "Ponovi vodič", "Pretplate"];
  for (const title of titles) { await card.getByRole("button", { name: "Dalje" }).click(); await expect(card).toContainText(title); }
  await card.getByRole("button", { name: "Gotovo" }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(2000);
  await expect(page.locator(".zTourCard")).toHaveCount(0);
});
