// Redoslijed u odabiru valute (isti kod je na webu: apps/web/src/currencyOrder.ts).
// Gore su "moje valute" iz postavki; ako ih nema, zadnje korištene. Uvijek se nude i valute koje moraju biti
// dostupne (osnovna valuta grupe, valuta računa koji se uređuje, valuta prepoznata na skeniranom računu).
// Ostale su iza "Prikaži sve valute"; pretraga uvijek traži među svima.

/** @param {{code:string,name:string}[]} all
 *  @param {{preferred:string[],recent:string[],always:(string|null|undefined)[],query:string,showAll:boolean}} o
 *  @returns {{mine:{code:string,name:string}[],rest:{code:string,name:string}[],hidden:number}} */
export function currencySections(all, o) {
  const byCode = new Map(all.map((c) => [c.code, c]));
  const row = (code) => byCode.get(code) ?? { code, name: code };
  const favourites = o.preferred.length ? o.preferred : o.recent.slice(0, 4);
  const codes = [...new Set([...favourites, ...o.always.filter((c) => !!c)])];
  const mine = codes.map(row);
  const q = o.query.trim().toLowerCase();
  if (q) {
    const hit = (c) => c.code.toLowerCase().includes(q) || c.name.toLowerCase().includes(q);
    return { mine: mine.filter(hit), rest: all.filter((c) => !codes.includes(c.code) && hit(c)), hidden: 0 };
  }
  const rest = all.filter((c) => !codes.includes(c.code));
  if (o.showAll || !favourites.length) return { mine, rest, hidden: 0 };
  return { mine, rest: [], hidden: rest.length };
}

/** Zadnje korištena valuta ide na početak popisa; najviše 6.
 *  @param {string[]} recent @param {string} code */
export const withRecent = (recent, code) => [code, ...recent.filter((c) => c !== code)].slice(0, 6);
