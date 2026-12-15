import { expect, test, type Page } from "@playwright/test";
import { collectErrors, skipExpoTours, uid, mockBillScans, mockCurrencies, tinyPng, twoRounds } from "./helpers";

// Expo aplikacija u pregledniku (npx expo start --web ili izvoz za web). Isti tijek kao na webu.
test.describe.configure({ mode: "serial" });
const shared = { user: "x" + uid(), group: "Expo E2E " + uid(), code: "", slug: "" };

async function acceptDialogs(page: Page) {
  page.on("dialog", (d) => void d.accept());
}

test("registracija, grupa, ikona, brzo dodavanje, promjena lozinke", async ({ page, context }) => {
  await skipExpoTours(context);
  await acceptDialogs(page);
  const noErrors = collectErrors(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Napravi račun" }).click();
  await page.getByLabel("Korisničko ime", { exact: true }).fill(shared.user);
  await page.getByLabel("E-pošta").fill(shared.user + "@test.hr");
  await page.getByLabel("Lozinka", { exact: true }).fill("lozinka123");
  await page.getByLabel("Ponovi lozinku").fill("lozinka123");
  await page.getByRole("button", { name: "Izradi račun" }).click();
  await expect(page.getByText("Prijava je uspjela")).toBeVisible();

  await page.goto("/new");
  await page.getByLabel("Naziv grupe").fill(shared.group);
  await page.getByLabel("Lozinka", { exact: true }).fill("tajna123");
  await page.getByLabel("Sudionik 1").fill("Ivo");
  await page.getByText("Dodaj sudionika").click();
  await page.getByLabel("Sudionik 2").fill("Maja");
  await page.getByRole("button", { name: "Napravi novu grupu" }).click();
  await expect(page).toHaveURL(/\/g\/[^/]+/);
  shared.slug = new URL(page.url()).pathname.split("/")[2];
  await expect(page.getByText("Tko ste vi?")).toBeVisible();
  await page.getByRole("button", { name: "Ivo" }).click();

  await page.getByRole("tab", { name: "Sudionici" }).click();
  const text = await page.locator("body").innerText();
  shared.code = text.match(/Kod grupe\s+([A-Z0-9]{6})/)?.[1] ?? "";
  expect(shared.code).toHaveLength(6);
  await page.getByRole("button", { name: "Postavke grupe" }).click();
  await page.getByRole("radio", { name: "Putovanje" }).click();
  await expect(page.getByRole("radio", { name: "Putovanje" })).toHaveAttribute("aria-checked", "true");

  await page.getByRole("button", { name: "Dodaj trošak" }).click();
  await page.getByText("Upiši ručno").click();
  await expect(page).toHaveURL(/\/add-expense$/);

  // promjena lozinke: ovaj uređaj ostaje prijavljen (dobije novi token)
  await page.goto("/settings");
  await page.getByRole("button", { name: "Promijeni lozinku" }).click();
  await page.getByLabel("Trenutačna lozinka").fill("lozinka123");
  await page.getByLabel("Nova lozinka").fill("novalozinka9");
  await page.getByLabel("Ponovi novu lozinku").fill("novalozinka9");
  await page.getByRole("button", { name: "Spremi lozinku" }).click();
  await expect(page.getByText("Lozinka je promijenjena")).toBeVisible();
  await page.goto(`/g/${shared.slug}`);
  await expect(page.getByText(shared.group).first()).toBeVisible();
  await expect(page.getByText("Prijava je istekla")).toHaveCount(0);
  noErrors();
});

test("gost: kod grupe, \"Nema me na popisu\", napuštanje grupe", async ({ page, context }) => {
  await skipExpoTours(context);
  await context.addInitScript(() => localStorage.setItem("splitit.guestChosen", "true"));
  await acceptDialogs(page);
  const noErrors = collectErrors(page);
  await page.goto("/join");
  await page.getByLabel("Kod grupe").fill(shared.code);
  await page.getByLabel("Lozinka", { exact: true }).fill("tajna123");
  await page.getByRole("button", { name: "Pridruži se grupi" }).click();
  await expect(page.getByText("Tko ste vi?")).toBeVisible();
  // Ivo je zauzet (vlasnik), pa je prigušen i ne može se odabrati
  await expect(page.getByRole("button", { name: /Ivo · ime je zauzeto/ })).toBeDisabled();
  await page.getByText("Nema me na popisu").click();
  await page.getByLabel("Tvoje ime").fill("Maja");
  await expect(page.getByText("Ime već postoji")).toBeVisible();
  await page.getByLabel("Tvoje ime").fill("Gost " + uid());
  await page.getByRole("button", { name: "Dodaj me i nastavi" }).click();
  await expect(page.getByText("Tko ste vi?")).toHaveCount(0);
  await page.getByRole("tab", { name: "Sudionici" }).click();
  await page.getByRole("button", { name: "Napusti grupu" }).click();
  await expect(page).not.toHaveURL(/\/g\//);
  await expect(page.getByText(shared.group)).toHaveCount(0);
  noErrors();
});

test("pretplate: isti redoslijed i sadržaj kao web", async ({ page, context }) => {
  await skipExpoTours(context);
  await page.goto("/subscriptions");
  await expect(page.getByText("Odaberite plan")).toBeVisible();
  const order = await page.getByText(/^(Pro\+|Pro|Besplatno)$/).allInnerTexts();
  expect(order).toEqual(["Pro+", "Pro", "Besplatno"]);
  await expect(page.getByText("Preporučeno")).toBeVisible();
});

test("istekla prijava: aplikacija odjavi korisnika i to javi", async ({ page, context }) => {
  await skipExpoTours(context);
  await context.addInitScript(() => {
    if (sessionStorage.getItem("e2e-auth")) return;
    localStorage.setItem("splitit:token", "neispravan.token.x");
    localStorage.setItem("splitit:user", JSON.stringify({ id: "nepostojeci", username: "stari" }));
    sessionStorage.setItem("e2e-auth", "1");
  });
  await page.goto("/settings");
  await expect(page.getByText("Prijava je istekla. Prijavi se ponovno.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("splitit:token"))).toBeNull();
});

test("prvo pokretanje: dobrodošlica i kad na uređaju već ima grupa", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("e2e-first")) return;
    localStorage.setItem("splitit.groups", JSON.stringify([{ slug: "stara-grupa", name: "Stara grupa", code: "ABC123" }]));
    sessionStorage.setItem("e2e-first", "1");
  });
  await page.goto("/");
  await expect(page.getByText("KAKO ŽELIŠ NASTAVITI?")).toBeVisible();
  await page.getByRole("button", { name: /Nastavi bez računa/ }).click();
  await expect(page.getByText("KAKO ŽELIŠ NASTAVITI?")).toHaveCount(0);
});

test("vodič: koraci, \"Preskoči\" i na zadnjem koraku, ne vraća se nakon \"Gotovo\"", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("splitit.guestChosen", "true"));
  await page.goto("/");
  const card = page.getByRole("alert");
  await expect(card.getByText(/^1 OD \d$/)).toBeVisible();
  for (let i = 0; i < 8 && (await page.getByRole("button", { name: "Dalje" }).count()); i++) {
    await page.getByRole("button", { name: "Dalje" }).click();
    await page.waitForTimeout(450);
  }
  await expect(page.getByRole("button", { name: "Gotovo" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Preskoči" })).toBeVisible();
  await page.getByRole("button", { name: "Gotovo" }).click();
  await expect(page.getByRole("button", { name: "Gotovo" })).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(2500);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("\"+\" otvara i zatvara brzo dodavanje", async ({ page, context }) => {
  await skipExpoTours(context);
  await page.addInitScript(() => localStorage.setItem("splitit.guestChosen", "true"));
  await page.goto("/");
  const fab = page.getByRole("button", { name: "Dodaj trošak" }).last();
  await fab.click();
  await expect(page.getByText(/U koju grupu\?|Prvo napravi grupu/)).toBeVisible();
  await fab.click();
  await expect(page.getByText(/U koju grupu\?|Prvo napravi grupu/)).toHaveCount(0);
});

test("grupa \"samo anonimni\" ostaje na uređaju nakon odjave i ponovne prijave; prijava otvara postavke", async ({ page, context }) => {
  await skipExpoTours(context);
  await acceptDialogs(page);
  const noErrors = collectErrors(page);
  const user = "an" + uid();
  const name = "Uređaj " + uid();
  await page.goto("/");
  await page.getByRole("button", { name: "Napravi račun" }).click();
  await page.getByLabel("Korisničko ime", { exact: true }).fill(user);
  await page.getByLabel("E-pošta").fill(user + "@test.hr");
  await page.getByLabel("Lozinka", { exact: true }).fill("lozinka123");
  await page.getByLabel("Ponovi lozinku").fill("lozinka123");
  await page.getByRole("button", { name: "Izradi račun" }).click();
  await expect(page).toHaveURL(/\/settings$/);

  await page.goto("/new");
  await page.getByLabel("Naziv grupe").fill(name);
  await page.getByLabel("Lozinka", { exact: true }).fill("tajna123");
  await page.getByLabel("Sudionik 1").fill("Ivo");
  await page.getByRole("button", { name: "Napravi novu grupu" }).click();
  await expect(page).toHaveURL(/\/g\/[^/]+/);

  await page.goto("/my-groups");
  await expect(page.getByText(name).first()).toBeVisible();
  await page.goto("/settings");
  await page.getByRole("button", { name: "Odjava" }).click();
  await page.goto("/my-groups");
  await expect(page.getByText(name).first()).toBeVisible();
  await page.reload();
  await expect(page.getByText(name).first()).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("Korisničko ime ili e-pošta").fill(user);
  await page.getByLabel("Lozinka", { exact: true }).fill("lozinka123");
  await page.getByRole("button", { name: "Prijava" }).last().click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.goto("/my-groups");
  await expect(page.getByText(name).first()).toBeVisible();
  noErrors();
});

test("drugi skenirani račun pridodaje stavke: Ožujsko 1+2, Heineken 1+1", async ({ page, context }) => {
  await skipExpoTours(context);
  await acceptDialogs(page);
  const noErrors = collectErrors(page);
  const user = "sk" + uid();
  await page.goto("/");
  await page.getByRole("button", { name: "Napravi račun" }).click();
  await page.getByLabel("Korisničko ime", { exact: true }).fill(user);
  await page.getByLabel("E-pošta").fill(user + "@test.hr");
  await page.getByLabel("Lozinka", { exact: true }).fill("lozinka123");
  await page.getByLabel("Ponovi lozinku").fill("lozinka123");
  await page.getByRole("button", { name: "Izradi račun" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.goto("/new");
  await page.getByLabel("Naziv grupe").fill("Kafić " + uid());
  await page.getByLabel("Lozinka", { exact: true }).fill("tajna123");
  await page.getByLabel("Sudionik 1").fill("Ivo");
  await page.getByRole("button", { name: "Napravi novu grupu" }).click();
  await expect(page).toHaveURL(/\/g\/[^/]+/);
  await page.getByRole("button", { name: "Ivo" }).click();

  await mockBillScans(page, twoRounds);
  await page.getByRole("button", { name: "Dodaj trošak" }).click();
  await page.getByText("Upiši ručno").click();
  await page.getByRole("radio", { name: /Po stavkama/ }).click();
  for (const n of [1, 2]) {
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: n === 1 ? "Učitaj sliku" : "Učitaj još jedan" }).click();
    await (await chooser).setFiles(tinyPng);
    await expect(page.getByText(`Skenirano računa: ${n}`)).toBeVisible();
  }
  await expect(page.getByText("Ožujsko")).toHaveCount(1);
  await expect(page.getByText("Heineken")).toHaveCount(1);
  await expect(page.getByText("3 × 3.00")).toBeVisible();
  await expect(page.getByText("2 × 4.00")).toBeVisible();
  await expect(page.getByText("9,00 €").first()).toBeVisible();
  await expect(page.getByText("8,00 €").first()).toBeVisible();
  noErrors();
});

test("moje valute u postavkama i valuta prepoznata na skeniranom računu", async ({ page, context }) => {
  await skipExpoTours(context);
  await acceptDialogs(page);
  const noErrors = collectErrors(page);
  await mockCurrencies(page);
  const user = "va" + uid();
  await page.goto("/");
  await page.getByRole("button", { name: "Napravi račun" }).click();
  await page.getByLabel("Korisničko ime", { exact: true }).fill(user);
  await page.getByLabel("E-pošta").fill(user + "@test.hr");
  await page.getByLabel("Lozinka", { exact: true }).fill("lozinka123");
  await page.getByLabel("Ponovi lozinku").fill("lozinka123");
  await page.getByRole("button", { name: "Izradi račun" }).click();
  await expect(page).toHaveURL(/\/settings$/);

  await page.getByRole("button", { name: "Odaberi", exact: true }).first().click();
  await page.getByRole("checkbox", { name: /^HUF/ }).click();
  await page.getByRole("checkbox", { name: /^EUR/ }).click();
  await page.getByRole("button", { name: "Spremi" }).click();
  await expect(page.getByText("HUF · EUR")).toBeVisible();

  await page.goto("/new");
  await page.getByLabel("Naziv grupe").fill("Valute " + uid());
  await page.getByLabel("Lozinka", { exact: true }).fill("tajna123");
  await page.getByLabel("Sudionik 1").fill("Ivo");
  await page.getByRole("button", { name: "Napravi novu grupu" }).click();
  await expect(page).toHaveURL(/\/g\/[^/]+/);
  await page.getByRole("button", { name: "Ivo" }).click();
  await mockBillScans(page, twoRounds, ["HUF", "EUR"]);
  await page.getByRole("button", { name: "Dodaj trošak" }).click();
  await page.getByText("Upiši ručno").click();

  await page.getByRole("button", { name: /^Odaberi valutu: EUR/ }).click();
  await expect(page.getByRole("radio", { name: /^(HUF|EUR) / })).toHaveCount(2);
  await expect(page.getByRole("radio", { name: /^USD/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Prikaži sve valute \(4\)/ }).click();
  await expect(page.getByRole("radio", { name: /^USD/ })).toBeVisible();
  await page.getByRole("button", { name: "Zatvori" }).click();

  await page.getByRole("radio", { name: /Po stavkama/ }).click();
  let chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Učitaj sliku" }).click();
  await (await chooser).setFiles(tinyPng);
  await expect(page.getByText("Račun je u valuti HUF — valuta je promijenjena.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Odaberi valutu: HUF/ })).toBeVisible();

  chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Učitaj još jedan" }).click();
  await (await chooser).setFiles(tinyPng);
  await expect(page.getByText(/Ovaj račun je u valuti EUR, a trošak u HUF/)).toBeVisible();
  await expect(page.getByText("Skenirano računa: 1")).toBeVisible();
  noErrors();
});

test("vodič za postavke: koraci bez lozinke za korisnika bez računa, ne vraća se nakon 'Gotovo'", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("splitit.guestChosen", "true");
    if (sessionStorage.getItem("e2e-set")) return;
    for (const id of ["home", "todo", "group", "bill", "billItems"]) localStorage.setItem("splitit.tour." + id, "true");
    sessionStorage.setItem("e2e-set", "1");
  });
  await page.goto("/settings");
  const card = page.getByRole("alert");
  await expect(card).toContainText("Tvoj račun");
  await expect(card.getByText(/^1 OD 5$/i)).toBeVisible();
  for (const title of ["Jezik i tema", "Moje valute", "Ponovi vodič", "Pretplate"]) {
    await page.getByRole("button", { name: "Dalje" }).click();
    await expect(card).toContainText(title);
  }
  await page.getByRole("button", { name: "Gotovo" }).click();
  await expect(page.getByRole("button", { name: "Gotovo" })).toHaveCount(0);
  await page.reload();
  await page.waitForTimeout(2500);
  await expect(page.getByRole("alert")).toHaveCount(0);
});
