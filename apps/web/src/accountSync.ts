import { api } from "./api";
import { adoptAccountCurrencies } from "./currencyPrefs";
import { getAuthToken, getAuthUser, isLoggedIn, saveAuth } from "./auth";
import { accountGroupSlugs, mergeAccountGroups, settleAccountGroups } from "./storage";

/** Povlači grupe prijavljenog računa sa servera i pamti ih na uređaju. Bez mreže tiho preskače. */
export async function syncAccountGroups(): Promise<boolean> {
  const user = getAuthUser();
  if (!isLoggedIn() || !user?.id) return false;
  try {
    const list = await api.getMyGroups({ background: true });
    mergeAccountGroups(user.id, list);
    await settleWithServer(user.id, new Set(list.map((g) => g.slug)));
    return true;
  } catch { return false; }
}

/** Pita server koje od grupa s računa ovaj uređaj ima pa ih zadrži kao grupe uređaja. */
export async function settleWithServer(account: string, listed: ReadonlySet<string> | null) {
  const slugs = accountGroupSlugs(account);
  if (!slugs.length) return;
  let owned: Set<string>;
  try { owned = new Set((await api.deviceAccess(slugs)).slugs); }
  catch {
    // Server bez provjere ili bez mreže: kod sinkronizacije ne diraj ništa, kod odjave kao prije.
    if (listed) return;
    owned = new Set();
  }
  settleAccountGroups(account, owned, listed);
}

/** Osvježi spremljenog korisnika (npr. profilnu sliku promijenjenu na drugom uređaju). */
export async function refreshAuthUser(): Promise<void> {
  const token = getAuthToken();
  if (!token) return;
  try {
    const { user } = await api.me();
    const cur = getAuthUser();
    if (getAuthToken() === token) adoptAccountCurrencies(user);
    if (getAuthToken() === token && (cur?.avatarImage !== user.avatarImage || cur?.username !== user.username)) saveAuth(token, { ...cur, ...user });
  } catch { /* bez mreže ili istekla prijava: zadrži postojeće */ }
}
