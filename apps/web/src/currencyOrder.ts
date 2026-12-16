// Redoslijed u odabiru valute (isti kod je u Expo aplikaciji: src/currencyOrder.mjs).
// Gore su "moje valute" iz postavki; ako ih nema, zadnje korištene. Uvijek se nude i valute koje moraju biti
// dostupne (osnovna valuta grupe, valuta računa koji se uređuje, valuta prepoznata na skeniranom računu).
// Ostale su iza "Prikaži sve valute"; pretraga uvijek traži među svima.
export type CurrencyRow = { code: string; name: string };

export function currencySections(
  all: CurrencyRow[],
  o: { preferred: string[]; recent: string[]; always: (string | null | undefined)[]; query: string; showAll: boolean }
): { mine: CurrencyRow[]; rest: CurrencyRow[]; hidden: number } {
  const byCode = new Map(all.map((c) => [c.code, c]));
  const row = (code: string) => byCode.get(code) ?? { code, name: code };
  const favourites = o.preferred.length ? o.preferred : o.recent.slice(0, 4);
  const codes = [...new Set([...favourites, ...o.always.filter((c): c is string => !!c)])];
  const mine = codes.map(row);
  const q = o.query.trim().toLowerCase();
  if (q) {
    const hit = (c: CurrencyRow) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
    return { mine: mine.filter(hit), rest: all.filter((c) => !codes.includes(c.code) && hit(c)), hidden: 0 };
  }
  const rest = all.filter((c) => !codes.includes(c.code));
  if (o.showAll || !favourites.length) return { mine, rest, hidden: 0 };
  return { mine, rest: [], hidden: rest.length };
}

/** Zadnje korištena valuta ide na početak popisa; najviše 6. */
export const withRecent = (recent: string[], code: string) => [code, ...recent.filter((c) => c !== code)].slice(0, 6);
