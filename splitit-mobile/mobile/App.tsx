import { adoptAccountCurrencies, setCurrencyScope } from "./src/currencyPrefs";
import {HomeDash} from "./src/HomeDash";
import { BottomTabs } from "./src/BottomTabs";
import { QuickAdd, type QuickKind } from "./src/QuickAdd";
import { Welcome } from "./src/Welcome";
import {ActivityScreen} from "./src/ActivityScreen";
import {getColors, getPalette, DEFAULT_PALETTE, appearanceLabels, type PaletteId, type ThemeMode} from './src/palettes';
import {PalettePicker} from './src/PalettePicker';
import {LanguagePicker} from './src/LanguagePicker';
import {ReceiptMark} from "./src/FineLine";
import { DesktopSidebar } from "./src/DesktopSidebar";
import translations from "./src/translations.json";
import { Account, Plans } from "./src/Account";
import { request } from "./src/api";
import type { Session } from "./src/storage";
import { useWindowDimensions, useColorScheme } from "react-native";
import { syncOutbox } from "./src/outbox";
import { IdentityScreen } from "./src/IdentityScreen";
import { ask } from "./src/WorkflowPanels";
import { invitationCode } from "./src/domain.mjs";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  Modal,
  ActivityIndicator,
  AppState,
  BackHandler,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  View,
} from "react-native";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import {
  api,
  onAuthChange,
  setLegacyCredential,
  setParticipant,
  API_URL,
  WEB_URL,
} from "./src/api";
import { storage, SavedGroup } from "./src/storage";
import type { Group, Expense } from "./src/types";
import {
  UI,
  Button,
  Card,
  Chip,
  Heading,
  Icon,
  Field,
  Page,
  Txt,
  s,
} from "./src/ui";
import { GroupScreen, Snapshot } from "./src/GroupScreen";
import { GroupStatsScreen, OverallStatsScreen } from "./src/StatsScreen";
import { SettingsScreen } from "./src/SettingsScreen";
import { MyGroupsScreen } from "./src/MyGroupsScreen";
import { Tour, TourProvider, resetTours } from "./src/Tour";
import { useFonts } from "expo-font";
import { FONTS } from "./src/font";
import { useKeyboardOpen } from "./src/keyboard";
import { ExpenseEditor } from "./src/ExpenseEditor";
import { GroupForm } from "./src/Forms";
type Screen =
  | "home"
  | "groups"
  | "settings"
  | "activity"
  | "create"
  | "join"
  | "group"
  | "expense"
  | "account"
  | "plans"
  | "welcome"
  | "stats"
  | "groupStats";
export default function App() {
  // Isti font kao web; ako se font ne učita (npr. greška), aplikacija ipak nastavlja sa sistemskim.
  const [fontsLoaded, fontError] = useFonts(FONTS);
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <TourProvider>
        <Main />
      </TourProvider>
    </SafeAreaProvider>
  );
}
function Main() {
  const insets = useSafeAreaInsets();
  const width = useWindowDimensions().width,
    desktop = width >= 1024,
    grid = width >= 768;
  const [session, setSession] = useState<Session | null>(null),
    scope = useRef("guest");
  const [notice, notify] = useState(""),
    [changed, markChanged] = useState(false);
  const [routed, setRouted] = useState(false),
    readingRoute = useRef(false);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => notify(""), 4000);
    return () => clearTimeout(timer);
  }, [notice]);
  const [locale, setLocale] = useState<"hr" | "en" | "de" | "ja">("hr");
  const systemTheme = useColorScheme();
  const [themeMode, setThemeMode] = useState<ThemeMode>('system');
  const [paletteId, setPaletteId] = useState<PaletteId>(DEFAULT_PALETTE);
  const isDark = themeMode === 'dark' || themeMode === 'system' && systemTheme === 'dark';
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [screen, setScreen] = useState<Screen>("home");
  const [groupSearch, setGroupSearch] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [groups, setGroups] = useState<SavedGroup[]>([]);
  const [deviceScope, setDeviceScope] = useState("guest");
  const [data, setData] = useState<Snapshot | null>(null);
  const [tab, setTab] = useState("overview");
  const keyboardOpen = useKeyboardOpen();
  const [quick, setQuick] = useState(false);
  // Brzo dodavanje ostaje prikazano još trenutak nakon zatvaranja (animacija zatvaranja, kao na webu).
  const [quickShown, setQuickShown] = useState(false);
  useEffect(() => {
    if (quick) { setQuickShown(true); return; }
    const timer = setTimeout(() => setQuickShown(false), 230);
    return () => clearTimeout(timer);
  }, [quick]);
  const [startRegister, setStartRegister] = useState(false);
  const needWelcome = useRef(false);
  const [editingExpense, setEditingExpense] = useState<Expense | undefined>();
  const [startCamera, setStartCamera] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [initialCode, setInitialCode] = useState("");
  // Profilna slika računa (za početnu i postavke); spremljena lokalno da se prikaže i bez mreže.
  const [myAvatar, setMyAvatar] = useState<string | null>(null);
  const gate = useRef(false);
  const groupLoads = useRef(new Map<string, Promise<void>>());
  const groupsRef = useRef(groups);
  const c = getColors(paletteId, isDark);
  const t = (hr: string, en: string) =>
    locale === "hr"
      ? hr
      : locale === "en"
        ? en
        : (translations[locale] as Record<string, string>)[en] || en;
  // Jedan popis grupa na uređaju (isto kao web): grupe uređaja bez oznake računa vide se uvijek,
  // grupe koje su došle s računa (account) vide se samo dok je taj račun prijavljen.
  const allGroups = useRef<SavedGroup[]>([]);
  const visibleFor = (list: SavedGroup[], uid?: string) => list.filter((g) => !g.account || g.account === uid);
  const persistAll = async (all: SavedGroup[]) => {
    allGroups.current = all;
    await storage.write("groups", all);
    const shown = visibleFor(all, scope.current === "guest" ? undefined : scope.current);
    groupsRef.current = shown;
    setGroups(shown);
  };
  const persistGroups = async (next: SavedGroup[]) => {
    const uid = scope.current === "guest" ? undefined : scope.current;
    const hidden = allGroups.current.filter((g) => g.account && g.account !== uid && !next.some((x) => x.slug === g.slug));
    await persistAll([...next, ...hidden]);
  };
  /**
   * Pita server koje grupe s računa ovaj uređaj zapravo ima (stvorio ih je ili im se pridružio):
   * te ostaju na uređaju i nakon odjave. drop: koje grupe s računa maknuti ako ih uređaj nema
   * (one koje račun više ne vraća, ili sve grupe računa pri odjavi). Bez odgovora servera ne miče ništa.
   */
  const settleGroups = async (drop?: (g: SavedGroup) => boolean) => {
    const flagged = allGroups.current.filter((g) => g.account);
    if (!flagged.length) return;
    let owned: Set<string>;
    try { owned = new Set((await api.deviceAccess(flagged.map((g) => g.slug))).slugs); } catch { return; }
    const next: SavedGroup[] = [];
    for (const g of allGroups.current) {
      if (!g.account) next.push(g);
      else if (owned.has(g.slug) && g.accessType !== "REGISTERED_ONLY") next.push({ ...g, account: undefined });
      else if (!drop?.(g)) next.push(g);
    }
    await persistAll(next);
  };
  const saveGroup = async (g: Group) => {
    const prior = groupsRef.current.find((x) => x.slug === g.slug);
    const id = prior?.participantId;
    const p = g.people.find((x) => x.id === id);
    await persistGroups([
      {
        ...prior,
        // Grupa stvorena/otvorena na ovom uređaju pripada uređaju i ostaje i nakon odjave;
        // samo grupe "samo registrirani" (bez računa nisu dostupne) vežu se uz račun.
        account: prior ? prior.account : g.accessType === "REGISTERED_ONLY" && scope.current !== "guest" ? scope.current : undefined,
        accessType: g.accessType,
        archived: g.archived,
        avatar: g.avatar,
        memberCount: g.people.filter((p) => !p.inactive).length,
        slug: g.slug,
        name: g.name,
        code: g.code,
        participantId: p?.id,
        participantName: p?.name,
      },
      ...groupsRef.current.filter((x) => x.slug !== g.slug),
    ]);
  };
  const run = useCallback(async (fn: () => Promise<void>) => {
    if (gate.current) return false;
    gate.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      gate.current = false;
      setBusy(false);
    }
  }, []);
  async function load(slug: string, ensureFresh = false) {
    const existing = groupLoads.current.get(slug);
    if (existing) {
      try {
        await existing;
      } catch (error) {
        if (!ensureFresh) throw error;
      }
      if (ensureFresh) await load(slug);
      return;
    }

    let request: Promise<void>;
    request = (async () => {
      try {
        const { group, drafts, settlements, history, workflow } =
          await api.snapshot(slug);
        await saveGroup(group);
        const snapshot = { group, drafts, settlements, history, workflow };
        await storage.write(`snapshot.${deviceScope}.${slug}`, snapshot);
        const savedId = groupsRef.current.find((x) => x.slug === slug)?.participantId;
        const selected =
          workflow.people.find((p) => p.id === savedId && !p.inactive &&
            (session ? p.mine : !p.accountLinked)) ??
          workflow.people.find((p) => p.mine && !p.inactive);
        await persistGroups(
          groupsRef.current.map((x) =>
            x.slug === slug
              ? {
                  ...x,
                  participantId: selected?.id,
                  participantName: selected?.name,
                  currency: group.currency || "EUR",
                  balance: settlements.balances.find((p) => p.id === selected?.id)
                    ?.balance,
                  draftCount: group.expenses.filter(
                    (e) =>
                      e.allocationComplete === false || e.paymentIncomplete,
                  ).length,
                }
              : x,
          ),
        );
        setParticipant(selected?.id);
        setData(snapshot);
        markChanged(false);
      } catch (error) {
        if (
          error instanceof Error &&
          /network|fetch|timeout|veza|isteklo/i.test(error.message) &&
          !(error as any).status
        ) {
          const cached = await storage.read<Snapshot | null>(
            `snapshot.${deviceScope}.${slug}`,
            null,
          );
          if (cached) {
            const savedId = groupsRef.current.find((x) => x.slug === slug)?.participantId;
            setParticipant(
              cached.workflow.people.find((p) => p.id === savedId && !p.inactive &&
                (session ? p.mine : !p.accountLinked))?.id ??
                cached.workflow.people.find((p) => p.mine && !p.inactive)?.id,
            );
            setData({ ...cached, offline: true });
            return;
          }
        }
        throw error;
      }
    })().finally(() => {
      if (groupLoads.current.get(slug) === request)
        groupLoads.current.delete(slug);
    });
    groupLoads.current.set(slug, request);
    await request;
  }
  async function openGroup(g: Group) {
    await load(g.slug);
    setTab("overview");
    setScreen("group");
  }
  async function refresh() {
    if (data) await load(data.group.slug, true);
  }
  function nav(next: Screen) {
    setError("");
    setScreen(next);
  }
  function back() {
    if (gate.current) return;
    if (screen === "expense") {
      nav("group");
    } else nav("groups");
  }
  useEffect(() => {
    void run(async () => {
      const [a, gs, prefs] = await Promise.all([
        storage.legacySession(),
        storage.read<SavedGroup[]>("groups", []),
        storage.read<{locale:string; dark?:boolean; mode?:ThemeMode; palette?:string}>("prefs", { locale: "hr" }),
      ]);
      setDeviceScope(a?.user.id || "guest");
      setLegacyCredential(a?.token);
      scope.current = a?.user.id || "guest";
      void setCurrencyScope(a?.user.id);
      setSession(a);
      // Starije verzije su grupe prijavljenog računa držale u zasebnom popisu ("groups.<račun>"):
      // spoje se u jedan popis s oznakom računa (stari popisi se ne brišu), a provjera servera
      // zatim vrati grupe ovog uređaja (npr. "samo anonimni" stvorene dok si bio prijavljen).
      const all = [...gs];
      for (const key of await storage.keys("groups.")) {
        const owner = key.slice("groups.".length);
        if (!owner) continue;
        for (const g of await storage.read<SavedGroup[]>(key, []))
          if (!all.some((x) => x.slug === g.slug)) all.push({ ...g, account: g.account ?? owner });
      }
      allGroups.current = all;
      if (all.length !== gs.length) await storage.write("groups", all);
      const entries = visibleFor(all, a?.user.id);
      groupsRef.current = entries;
      setGroups(entries);
      void settleGroups();
      const guestChosen = await storage.read<boolean>("guestChosen", false);
      // Prvo pokretanje (isto kao web): prijava, registracija ili nastavak bez računa, i kad na uređaju već ima grupa.
      if (!a && !guestChosen) { needWelcome.current = true; setScreen("welcome"); }
      // Keep the initial Home screen; invitation links are handled separately.
      setLocale(
        ["de", "ja", "en"].includes(prefs.locale)
          ? (prefs.locale as "de" | "ja" | "en")
          : "hr",
      );
      setThemeMode(['system','light','dark'].includes(prefs.mode || '') ? prefs.mode! : typeof prefs.dark === 'boolean' ? (prefs.dark ? 'dark' : 'light') : 'system');
      setPaletteId(getPalette(prefs.palette).id);
    }).then(() => setReady(true));
  }, [run]);
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (screen === "groups") return busy;
      back();
      return true;
    });
    return () => sub.remove();
  }, [screen, busy, locale, data]);
  useEffect(() => {
    if (!ready) return;
    const handle = (url: string) => {
      const code = invitationCode(url, WEB_URL);
      if (code) {
        setInitialCode(code);
        setScreen("join");
      }
    };
    void Linking.getInitialURL().then((url) => {
      if (url) handle(url);
    });
    const sub = Linking.addEventListener("url", ({ url }) => handle(url));
    return () => sub.remove();
  }, [ready]);
  // Refresh an open group after returning from the web/camera/background. Never clobber an editor.
  useEffect(() => {
    if (screen !== "group" || !data) return;
    const slug = data.group.slug;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void run(() => load(slug));
    });
    return () => sub.remove();
  }, [screen, data?.group.slug, run]);
  const current = groups.find((x) => x.slug === data?.group.slug);
  useEffect(
    () => setParticipant(current?.participantId),
    [current?.participantId],
  );
  const preferences = (
    language: "hr" | "en" | "de" | "ja",
    mode: ThemeMode = themeMode,
    palette: PaletteId = paletteId,
  ) =>
    void run(async () => {
      await storage.write("prefs", { locale: language, mode, palette });
      setLocale(language);
      setThemeMode(mode);
      setPaletteId(palette);
    });
  useEffect(() => {
    let live = true;
    if (!session) { setMyAvatar(null); return; }
    void storage.read<string | null>("avatar." + session.user.id, null).then((a) => { if (live && a) setMyAvatar(a); });
    api.me().then(async (r) => { if (!live) return; adoptAccountCurrencies(session.user.id, r.user.preferredCurrencies); setMyAvatar(r.user.avatarImage ?? null); await storage.write("avatar." + session.user.id, r.user.avatarImage ?? null); }).catch(() => {});
    return () => { live = false; };
  }, [session?.user.id, screen === "settings"]);
  // Klizna prijava: spremi obnovljeni token; ako je prijava istekla, odjavi kao na webu.
  const [authExpired, setAuthExpired] = useState(0);
  useEffect(() => {
    onAuthChange((e) => {
      if ("expired" in e) return setAuthExpired((n) => n + 1);
      setSession((prev) => {
        if (!prev) return prev;
        const next = { ...prev, token: e.token };
        void storage.setSession(next);
        return next;
      });
    });
    return () => onAuthChange(undefined);
  }, []);
  useEffect(() => {
    if (!authExpired) return;
    void changeSession(null).then(() =>
      notify(t("Prijava je istekla. Prijavi se ponovno.", "Your sign-in has expired. Please sign in again.")),
    );
  }, [authExpired]);
  async function changeSession(next: Session | null) {
    await storage.setSession(next);
    setLegacyCredential(next?.token);
    scope.current = next?.user.id || "guest";
    void setCurrencyScope(next?.user.id);
    setDeviceScope(scope.current);
    setParticipant(undefined);
    setData(null);
    setSession(next);
    const previous = session?.user.id;
    const shown = visibleFor(allGroups.current, next?.user.id);
    groupsRef.current = shown;
    setGroups(shown);
    if (next) {
      // Odmah nakon prijave: grupe i podaci računa, pa postavke da se vidi da je prijava uspjela.
      nav("settings");
      void syncAccount(next);
    } else if (previous) {
      // Odjava: grupe ovog uređaja ostaju; grupe koje su došle s računa miču se s popisa uređaja.
      void settleGroups((g) => g.account === previous);
    }
    notify(
      next
        ? t("Prijava je uspjela.", "Signed in.")
        : t("Odjavljen/a si.", "Signed out."),
    );
  }
  // Grupe računa: spoji s popisom uređaja, zatim provjeri koje od njih uređaj zapravo ima.
  async function syncAccount(current = session) {
    if (!current) return;
    try {
      const list = await request<(SavedGroup & { accessType?: string })[]>("/groups/mine");
      if (scope.current !== current.user.id) return;
      const local = allGroups.current, account = current.user.id;
      await persistAll([
        ...list.map((g) => {
          const prev = local.find((x) => x.slug === g.slug);
          // Grupa koja je već bila na uređaju ostaje "uređajska"; nova je došla s računa.
          return { ...prev, ...g, ...(prev && !prev.account ? {} : { account }) };
        }),
        ...local.filter((x) => !list.some((g) => g.slug === x.slug)),
      ]);
      const listed = new Set(list.map((g) => g.slug));
      // Grupe s računa koje račun više ne vraća (npr. "bez prijave"), a uređaj ih nema, miču se s popisa.
      await settleGroups((g) => g.account === account && !listed.has(g.slug));
    } catch (e) {
      if (scope.current === current.user.id) setError(e instanceof Error ? e.message : String(e));
    }
  }
  useEffect(() => {
    if (!ready || !session || (screen !== "groups" && screen !== "home")) return;
    void syncAccount();
  }, [ready, session?.user.id, screen]);
  const routeLoad = useRef(load);
  routeLoad.current = load;
  useEffect(() => {
    if (Platform.OS !== "web" || !ready) return;
    const read = async () => {
      readingRoute.current = true;
      setRouted(false);
      try {
        const path = window.location.pathname.replace(/\/$/, "") || "/",
          match = path.match(/^\/g\/([^/]+)(\/add-expense|\/stats)?$/);
        if (match) {
          const ok = await run(() =>
            routeLoad.current(decodeURIComponent(match[1])),
          );
          setEditingExpense(undefined);
          setStartCamera(false);
          setScreen(ok ? (match[2] === "/stats" ? "groupStats" : match[2] ? "expense" : "group") : "groups");
        } else {
          const routes: Record<string, Screen> = {
            "/": "home",
            "/my-groups": "groups",
            "/activity": "activity",
            "/settings": "settings",
            "/join": "join",
            "/new": "create",
            "/login": "account",
            "/subscriptions": "plans",
            "/welcome": "welcome",
            "/stats": "stats",
          };
          setScreen(path === "/" && needWelcome.current ? "welcome" : routes[path] || "home");
          if (path === "/join")
            setInitialCode(
              new URLSearchParams(window.location.search).get("code") || "",
            );
        }
      } finally {
        readingRoute.current = false;
        setRouted(true);
      }
    };
    void read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [ready]);
  useEffect(() => {
    if (Platform.OS !== "web" || !routed || readingRoute.current) return;
    const paths: Record<string, string> = {
      home: "/",
      create: "/new",
      join: "/join",
      groups: "/my-groups",
      activity: "/activity",
      account: "/login",
      plans: "/subscriptions",
      settings: "/settings",
      welcome: "/welcome",
      stats: "/stats",
    };
    const path =
      paths[screen] ||
      (data
        ? "/g/" +
          encodeURIComponent(data.group.slug) +
          (screen === "expense" ? "/add-expense" : screen === "groupStats" ? "/stats" : "")
        : "/");
    if (window.location.pathname !== path)
      window.history.pushState(
        null,
        "",
        path +
          (screen === "join" && initialCode
            ? "?code=" + encodeURIComponent(initialCode)
            : ""),
      );
  }, [routed, screen, data?.group.slug, initialCode]);
  useEffect(() => {
    if (!data || data.offline || screen !== "group") return;
    let alive = true,
      busy = false,
      last: string | undefined;
    const poll = async () => {
      if (busy || AppState.currentState !== "active") return;
      busy = true;
      try {
        const r = await request<{ lastChangedAt: string }>(
          "/groups/" + encodeURIComponent(data.group.slug) + "/last-changed-at",
        );
        if (alive) {
          if (last && last !== r.lastChangedAt) markChanged(true);
          last = r.lastChangedAt;
        }
      } catch {
      } finally {
        busy = false;
      }
    };
    void poll();
    const timer = setInterval(poll, 15000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [screen, data]);
  const remove = (g: SavedGroup) =>
    ask(
      t("Ukloniti iz mojih grupa?", "Remove from my groups?"),
      t(
        "Uklanja se samo prečac na ovom uređaju. Grupa i računi ostaju sačuvani.",
        "Only this device shortcut is removed. The group and bills are kept.",
      ),
      () =>
        void run(() =>
          persistGroups(groupsRef.current.filter((x) => x.slug !== g.slug)),
        ),
    );
  useEffect(() => {
    if (!ready) return;
    let active = true;
    const tick = async () => {
      if (AppState.currentState !== "active") return;
      try {
        const sent = await syncOutbox();
        if (active && sent && screen === "group" && data)
          await load(data.group.slug);
      } catch {
        /* Queue remains stored; panel displays permanent errors. */
      }
    };
    void tick();
    const timer = setInterval(tick, 20000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void tick();
    });
    return () => {
      active = false;
      clearInterval(timer);
      subscription.remove();
    };
  }, [ready, deviceScope, screen, data?.group.slug]);
  const needsIdentity =
    (screen === "group" || screen === "expense") &&
    !!data &&
    !data.offline &&
    !data.workflow.people.some(
      (p) => p.id === current?.participantId && !p.inactive &&
        (session ? p.mine : !p.accountLinked),
    ) && !data.workflow.people.some((p) => p.mine && !p.inactive);
  // Donja traka: ne na ekranima koji je nemaju (kao web) ni dok je otvorena tipkovnica (prekrila bi polje).
  const tabsShown = !desktop && screen !== "expense" && screen !== "groupStats" && screen !== "welcome" && !needsIdentity && !keyboardOpen;
  // Ekrani preko cijelog zaslona na desktopu (kao web): dobrodošlica, prijava bez računa, "Tko ste vi?".
  const fullScreen = screen === "welcome" || needsIdentity || (screen === "account" && !session);
  return (
    <UI.Provider value={{ c, t, busy }}>
      <View
        style={{
          flex: 1,
          backgroundColor: c.bg,
          paddingTop: insets.top,
          paddingLeft: desktop && !fullScreen ? 250 : insets.left,
          paddingRight: insets.right,
        }}
      >
        <StatusBar style={isDark ? "light" : "dark"} />
        {!["home", "activity", "welcome", "stats", "groupStats", "group", "settings", "groups", "expense", "account", "create", "join", "plans"].includes(screen) && (<View
          style={{
            height: 52,
            paddingHorizontal: 40,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <View style={s.row}>
            {!["home", "groups", "settings", "activity"].includes(screen) && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("Natrag", "Back")}
                disabled={busy}
                onPress={back}
                style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}
              >
                <Icon name="back" color={c.ink} />
              </Pressable>
            )}
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                backgroundColor: c.accent,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="check" size={21} color={c.bg} />
            </View>
            <Txt bold size={22}>{screen === "group" ? data?.group.name : screen === "settings" ? t("Postavke","Settings") : screen === "groups" ? t("Grupe","Groups") : ""}</Txt>
          </View>
          {
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("Postavke", "Settings")}
              disabled={busy || screen === "expense"}
              onPress={() => nav("settings")}
              style={{
                minWidth: 44,
                height: 44,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon name="settings" color={c.accent} />
            </Pressable>
          }
        </View>)}
        {!!notice && (
          <View
            accessibilityLiveRegion="polite"
            style={{
              padding: 10,
              marginHorizontal: 12,
              backgroundColor: c.tint,
              borderRadius: 12,
            }}
          >
            <Txt>{notice}</Txt>
          </View>
        )}
        {changed && screen === "group" && (
          <Card>
            <Txt>
              {t("Netko je ažurirao grupu.", "Someone updated this group.")}
            </Txt>
            <Button
              compact
              secondary
              label={t("Učitaj promjene", "Load changes")}
              onPress={() => void run(refresh)}
            />
          </Card>
        )}
        {error !== "" && (
          <View
            accessibilityRole="alert"
            style={{
              padding: 14,
              marginHorizontal: 12,
              marginBottom: 8,
              borderRadius: 12,
              backgroundColor: isDark ? "#482927" : "#FCE9E7",
            }}
          >
            <Txt style={{ color: c.danger }}>{error}</Txt>
            <Pressable
              accessibilityRole="button"
              onPress={() => setError("")}
              style={{ paddingTop: 10, minHeight: 44 }}
            >
              <Txt bold>{t("Zatvori", "Dismiss")}</Txt>
            </Pressable>
          </View>
        )}
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          // Android (Expo SDK 57) uvijek crta rub do ruba pa "resize" ne radi: i tamo treba "padding".
          behavior={Platform.OS === "web" ? undefined : "padding"}
        >
          {!ready ? (
            <View style={{ flex: 1 }} />
          ) : (
            <>
              {screen === "welcome" && (
                <Welcome
                  onLogin={() => { setStartRegister(false); nav("account"); }}
                  onRegister={() => { setStartRegister(true); nav("account"); }}
                  onGuest={() => void run(async () => { needWelcome.current = false; await storage.write("guestChosen", true); nav("home"); })}
                  onJoin={(code) => void run(async () => { needWelcome.current = false; await storage.write("guestChosen", true); setInitialCode(code); nav("join"); })}
                />
              )}
              {screen === "account" && (
                <Account key={startRegister ? "reg" : "log"} onBack={() => nav(session ? "settings" : "home")} startRegister={startRegister} session={session} change={changeSession} run={run} onSkip={() => void run(async () => { await storage.write("guestChosen", true); nav("home"); })} />
              )}
              {screen === "plans" && <Plans onHome={() => nav("home")} />}
              {screen === "home" && (
                <HomeDash
                  groups={groups}
                  scope={deviceScope}
                  onTodo={(slug, kind) => void run(async () => { await load(slug); setTab(kind === "claim" ? "overview" : "debts"); nav("group"); })}
                  username={session?.user.username}
                  avatar={myAvatar}
                  onStats={() => nav("stats")}
                  onOpen={(g) => void run(async () => { await load(g.slug); setTab("overview"); nav("group"); })}
                  onCreate={() => nav("create")}
                  onJoin={() => nav("join")}
                  onAll={() => nav("groups")}
                  onProfile={() => nav("settings")}
                />
              )}
              {screen === "stats" && (
                <OverallStatsScreen groups={groups} scope={deviceScope} onBack={() => nav("home")} />
              )}
              {screen === "groupStats" && data && (
                <GroupStatsScreen data={data} participantId={current?.participantId} onBack={() => nav("group")}
                  onOpenExpense={(e) => { setEditingExpense(e); setStartCamera(false); setEditorKey((k) => k + 1); nav("expense"); }} />
              )}
              {screen === "activity" && (
                <ActivityScreen groups={groups} scope={deviceScope} onOpen={(slug) => void run(async () => { await load(slug); setTab("overview"); nav("group"); })} />
              )}
              {screen === "groups" && (
                <MyGroupsScreen groups={groups} scope={deviceScope} onCreate={() => nav("create")} onJoin={() => nav("join")}
                  onRemove={session ? undefined : (g) => remove(g)}
                  onOpen={(g) => void run(async () => { await load(g.slug); setTab("overview"); nav("group"); })} />
              )}
              {screen === "settings" && (
                <SettingsScreen session={session} avatar={myAvatar} setAvatar={async (a) => { setMyAvatar(a); if (session) await storage.write("avatar." + session.user.id, a); }}
                  locale={locale} themeMode={themeMode} paletteId={paletteId} preferences={preferences} run={run}
                  onLogin={() => { setStartRegister(false); nav("account"); }} onRegister={() => { setStartRegister(true); nav("account"); }}
                  onSignOut={() => void run(() => changeSession(null))} onPlans={() => nav("plans")}
                  onTour={() => void resetTours().then(() => nav("home"))} />
              )}
              {(screen === "create" || screen === "join") && (
                <GroupForm
                  key={`${screen}-${initialCode}`}
                  signedIn={!!session}
                  onBack={() => nav(groups.length ? "groups" : "home")}
                  create={screen === "create"}
                  initialCode={screen === "join" ? initialCode : ""}
                  run={run}
                  open={openGroup}
                />
              )}
              {needsIdentity &&
                data?.group.accessType === "REGISTERED_ONLY" && (
                  <Page>
                    <Card>
                      <Txt bold>
                        {t(
                          "Sudionik povezan s tvojim računom nije aktivan.",
                          "The participant linked to your account is unavailable.",
                        )}
                      </Txt>
                      <Txt>
                        {t(
                          "Ako je članstvo deaktivirano, obrati se administratoru grupe.",
                          "If your membership is inactive, contact the group administrator.",
                        )}
                      </Txt>
                      <Button
                        secondary
                        label={t("Moje grupe", "My groups")}
                        onPress={() => nav("groups")}
                      />
                    </Card>
                  </Page>
                )}
              {needsIdentity &&
                data &&
                data.group.accessType !== "REGISTERED_ONLY" && (
                  <IdentityScreen
                    key={data.group.slug}
                    group={data.group}
                    workflow={data.workflow}
                    run={run}
                    guest={!session}
                    leave={() => nav("groups")}
                    done={async (id) => {
                      setParticipant(id);
                      const person = data.group.people.find((x) => x.id === id);
                      await persistGroups(
                        groupsRef.current.map((x) =>
                          x.slug === data.group.slug
                            ? { ...x, participantId: id, participantName: person?.name }
                            : x,
                        ),
                      );
                      await refresh();
                      setTab("overview");
                    }}
                  />
                )}
              {screen === "group" && data && !needsIdentity && (
                <GroupScreen
                  key={data.group.slug}
                  data={data}
                  tab={tab}
                  setTab={setTab}
                  run={run}
                  refresh={refresh}
                  participantId={current?.participantId}
                  guest={!session}
                  notify={notify}
                  onBack={() => nav("groups")}
                  onStats={() => nav("groupStats")}
                  onLeft={async () => {
                    const slug = data.group.slug;
                    await persistGroups(groupsRef.current.filter((x) => x.slug !== slug));
                    setParticipant(undefined);
                    setData(null);
                    nav("home");
                  }}
                  choose={async (id) => {
                    await api.claim(data.group.slug, id);
                    setParticipant(id);
                    const person = data.group.people.find((x) => x.id === id);
                    await persistGroups(
                      groupsRef.current.map((x) =>
                        x.slug === data.group.slug
                          ? {
                              ...x,
                              participantId: id,
                              participantName: person?.name,
                            }
                          : x,
                      ),
                    );
                    await refresh();
                  }}
                  onAdd={(camera = false) => {
                    setEditingExpense(undefined);
                    setStartCamera(camera);
                    setEditorKey((k) => k + 1);
                    nav("expense");
                  }}
                  onEdit={(expense) => {
                    setEditingExpense(expense);
                    setStartCamera(false);
                    setEditorKey((k) => k + 1);
                    nav("expense");
                  }}
                />
              )}
              {screen === "expense" && data && !needsIdentity && (
                <ExpenseEditor
                  key={editorKey}
                  onBack={() => nav("group")}
                  avatars={Object.fromEntries(data.workflow.people.map((p) => [p.id, p.avatar]))}
                  expense={editingExpense}
                  participantId={current?.participantId}
                  offline={!!data.offline}
                  startCamera={startCamera}
                  group={{
                    ...data.group,
                    people: editingExpense
                      ? data.group.people
                      : data.group.people.filter((p) => !p.inactive),
                    locked:
                      data.group.locked ||
                      !!data.group.archived ||
                      (!!editingExpense && !!data.offline),
                  }}
                  run={run}
                  done={async (queued) => {
                    if (!queued) await refresh();
                    notify(
                      queued
                        ? t("Račun čeka slanje.", "Expense queued.")
                        : t("Račun je spremljen.", "Expense saved."),
                    );
                    setTab("overview");
                    nav("group");
                  }}
                />
              )}
            </>
          )}
        </KeyboardAvoidingView>
        {desktop && !fullScreen && (
          <DesktopSidebar screen={screen} navigate={(id) => { setQuick(false); nav(id); }} onAdd={() => setQuick((q) => !q)}
            groups={groups} currentSlug={data?.group.slug} user={session?.user} avatar={myAvatar}
            onOpenGroup={(slug) => { setQuick(false); void run(async () => { await load(slug); setTab("overview"); nav("group"); }); }} />
        )}
        {quickShown && (
          <QuickAdd
            closing={!quick}
            groups={groups}
            initialSlug={["group", "expense", "groupStats"].includes(screen) ? data?.group.slug : undefined}
            bottomInset={insets.bottom}
            onClose={() => setQuick(false)}
            onCreate={() => { setQuick(false); nav("create"); }}
            onJoin={() => { setQuick(false); nav("join"); }}
            onPick={(slug: string, kind: QuickKind) => {
              setQuick(false);
              void run(async () => {
                await load(slug);
                if (kind === "pay") { setTab("debts"); nav("group"); return; }
                setTab("overview");
                setEditingExpense(undefined);
                setStartCamera(kind === "scan");
                setEditorKey((k) => k + 1);
                nav("expense");
              });
            }}
          />
        )}
        {tabsShown && (
          <BottomTabs active={screen} open={quick} bottomInset={insets.bottom} onNavigate={(id) => { setQuick(false); nav(id); }} onAdd={() => setQuick((q) => !q)} />
        )}
        {/* Vodič kroz aplikaciju: pokazuje se jednom po ekranu, kad nije otvoren drugi prozor. */}
        {ready && !busy && !quick && screen === "home" && <Tour key="home" id="home" scroll="home" lang={locale} />}
        {ready && !busy && !quick && screen === "home" && <Tour key="todo" id="todo" scroll="home" after="home" lang={locale} />}
        {ready && !busy && !quick && screen === "group" && data && !needsIdentity && <Tour key="group" id="group" scroll="group" lang={locale} />}
        {ready && !busy && !quick && screen === "settings" && <Tour key="settings" id="settings" scroll="settings" lang={locale} />}
        {ready && !quick && screen === "expense" && <Tour key={"bill" + editorKey} id="bill" scroll="bill" lang={locale} />}
        {ready && !quick && screen === "expense" && <Tour key={"billItems" + editorKey} id="billItems" scroll="bill" after="bill" lang={locale} />}
        {/* Ekrani bez donje trake (dobrodošlica, unos računa, "Tko ste vi?"…): razmak iznad Android/iOS navigacije. */}
        {!tabsShown && !keyboardOpen && (
          <View style={{ height: insets.bottom }} />
        )}
        <Modal
          visible={busy || !ready}
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => {}}
        >
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "rgba(0,0,0,0.18)",
              padding: 24,
            }}
          >
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={t("Učitavanje…", "Loading…")}
              accessibilityState={{ busy: true }}
              accessibilityLiveRegion="polite"
              style={{
                alignItems: "center",
                justifyContent: "center",
                gap: 14,
                minWidth: 180,
                paddingHorizontal: 28,
                paddingVertical: 24,
                borderRadius: 20,
                backgroundColor: c.card,
                borderWidth: 1,
                borderColor: c.line,
              }}
            >
              <ActivityIndicator size="large" color={c.accent} />
              <Txt bold size={16}>
                {t("Učitavanje…", "Loading…")}
              </Txt>
            </View>
          </View>
        </Modal>
      </View>
    </UI.Provider>
  );
}
