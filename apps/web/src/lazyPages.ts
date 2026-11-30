import { lazy, type ComponentType } from "react";

// Stranice se učitavaju zasebno (manji prvi paket = brže prvo otvaranje). Odmah nakon
// učitavanja aplikacije sve se dohvate u pozadini, pa je prijelaz na stranicu i dalje trenutan,
// a service worker ih spremi i za rad bez interneta.
const pages = {
  settings: () => import("./pages/SettingsPage"),
  login: () => import("./pages/LoginPage"),
  createGroup: () => import("./pages/CreateGroupPage"),
  joinGroup: () => import("./pages/JoinGroupPage"),
  activity: () => import("./pages/ActivityPage"),
  myGroups: () => import("./pages/MyGroupsPage"),
  subscriptions: () => import("./pages/SubscriptionsPage"),
  group: () => import("./pages/GroupPage"),
  addExpense: () => import("./pages/GroupAddExpensePage"),
  stats: () => import("./pages/StatsPage"),
};
type Pages = typeof pages;

/** Nakon objave nove verzije stari nazivi datoteka nestanu: jednom osvježi stranicu umjesto prazne stranice. */
async function load<K extends keyof Pages>(key: K) {
  try {
    const mod = await pages[key]();
    sessionStorage.removeItem("splitit:chunk-reload");
    return mod;
  } catch (error) {
    if (!sessionStorage.getItem("splitit:chunk-reload") && navigator.onLine) {
      sessionStorage.setItem("splitit:chunk-reload", "1");
      window.location.reload();
    }
    throw error;
  }
}

export function lazyPage(key: keyof Pages, name: string) {
  return lazy(async () => ({ default: (await load(key) as unknown as Record<string, ComponentType>)[name] }));
}

export function prefetchPages() {
  const run = () => {
    for (const key of Object.keys(pages) as (keyof Pages)[]) void pages[key]().catch(() => {});
  };
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
  const start = () => (idle ? idle(run) : setTimeout(run, 300));
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
}
