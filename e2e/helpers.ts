import { expect, type BrowserContext, type Page } from "@playwright/test";

export const uid = () => Math.random().toString(36).slice(2, 8);

/** Vodiči (coach marks) se preskaču da ne prekrivaju gumbe; jedan test ih provjerava posebno. */
export async function skipWebTours(ctx: BrowserContext) {
  await ctx.addInitScript(() => {
    for (const id of ["home", "todo", "group", "bill", "billItems"]) localStorage.setItem("splitit:tour:" + id, "1");
    localStorage.setItem("splitit:locale", "hr");
    localStorage.setItem("splitit:guestChosen", "1");
  });
}
export async function skipExpoTours(ctx: BrowserContext) {
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem("e2e")) return;
    for (const id of ["home", "todo", "group", "bill", "billItems"]) localStorage.setItem("splitit.tour." + id, "true");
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
