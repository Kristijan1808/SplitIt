// Moje valute: prijavljeni korisnik ih ima na računu (isti popis na webu i mobitelu),
// a bez računa se pamte na ovom uređaju. Zadnje korištene valute pamte se uvijek na uređaju.
import { useEffect, useState } from "react";
import { api } from "./api";
import { storage } from "./storage";
import { withRecent } from "./currencyOrder.mjs";

let scope = "guest", mine: string[] = [], recent: string[] = [];
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
const clean = (v: unknown): string[] => (Array.isArray(v) ? v.filter((c): c is string => typeof c === "string" && /^[A-Z]{3}$/.test(c)) : []);

/** Poziva se kad se promijeni prijava (uid) i na pokretanju. */
export async function setCurrencyScope(uid?: string) {
  scope = uid ?? "guest";
  const [list, last] = await Promise.all([storage.read<unknown>(`myCurrencies.${scope}`, []), storage.read<unknown>("recentCurrencies", [])]);
  mine = clean(list); recent = clean(last);
  changed();
}

/** Popis s računa (iz /auth/me) postaje lokalna kopija za brzi prikaz i rad bez mreže. */
export function adoptAccountCurrencies(uid: string, list?: string[]) {
  if (!list) return;
  void storage.write(`myCurrencies.${uid}`, list);
  if (scope === uid) { mine = clean(list); changed(); }
}

export async function saveMyCurrencies(list: string[]) {
  let next = [...new Set(list)];
  if (scope !== "guest") { const saved = await api.setMyCurrencies(next); if (Array.isArray(saved?.currencies)) next = saved.currencies; }
  await storage.write(`myCurrencies.${scope}`, next);
  mine = next;
  changed();
}

export const myCurrencies = () => mine;
export const recentCurrencies = () => recent;
export function rememberCurrency(code: string) {
  recent = withRecent(recent, code);
  void storage.write("recentCurrencies", recent);
}

export function useMyCurrencies() {
  const [list, setList] = useState(mine);
  useEffect(() => { const f = () => setList(mine); listeners.add(f); f(); return () => { listeners.delete(f); }; }, []);
  return list;
}
