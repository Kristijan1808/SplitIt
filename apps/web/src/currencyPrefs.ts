// Moje valute: prijavljeni korisnik ih ima na računu (isti popis na webu i mobitelu),
// a bez računa se pamte na ovom uređaju. Zadnje korištene valute pamte se uvijek na uređaju.
import { api } from "./api";
import { getAuthUser } from "./auth";
import { withRecent } from "./currencyOrder";

const LIST = "splitit:myCurrencies:", RECENT = "splitit:recentCurrencies";
const scope = () => getAuthUser()?.id ?? "guest";
const read = (key: string): string[] => {
  try { const v = JSON.parse(localStorage.getItem(key) || "[]"); return Array.isArray(v) ? v.filter((c) => typeof c === "string" && /^[A-Z]{3}$/.test(c)) : []; } catch { return []; }
};
const write = (key: string, list: string[]) => { try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* pun ili blokiran spremnik */ } };
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

export const myCurrencies = () => read(LIST + scope());
export const recentCurrencies = () => read(RECENT);
export const onCurrencyPrefs = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };

/** Popis s računa (iz /auth/me) postaje lokalna kopija za brzi prikaz. */
export function adoptAccountCurrencies(user: { id: string; preferredCurrencies?: string[] }) {
  if (!user.preferredCurrencies) return;
  write(LIST + user.id, user.preferredCurrencies);
  changed();
}

export async function refreshMyCurrencies() {
  if (!getAuthUser()) return;
  try { adoptAccountCurrencies((await api.me()).user); } catch { /* bez mreže: ostaje lokalna kopija */ }
}

export async function saveMyCurrencies(list: string[]) {
  const unique = [...new Set(list)];
  const user = getAuthUser();
  if (user) {
    const saved = await api.setMyCurrencies(unique);
    write(LIST + user.id, Array.isArray(saved?.currencies) ? saved.currencies : unique);
  } else write(LIST + "guest", unique);
  changed();
}

export function rememberCurrency(code: string) {
  write(RECENT, withRecent(recentCurrencies(), code));
}
