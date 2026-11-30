import React, { useEffect, useState } from "react";
import { View, Pressable, Image, useWindowDimensions } from "react-native";
import { ScrollView } from "./keyboard";
import { Text } from "./font";
import { Receipt, Plus, UsersRound } from "lucide-react-native";
import { Txt, useUI } from "./ui";
import { storage } from "./storage";
import { api } from "./api";
import type { SavedGroup } from "./storage";
import { GroupTile, StatsButton, money, shadow } from "./kit";
import { useTourRef, useTourScroll } from "./Tour";

/** Početna kao na webu: pozdrav, ukupni saldo (hero) sa Statistikom, "Čeka tebe", grupe po zadnjoj aktivnosti. */
export type TodoKind = "claim" | "pay" | "remind";
type Todo = { kind: TodoKind; slug: string; title: string; sub: string; btn: string };
type Extra = { lastAt: string; todos: Todo[]; balance?: number; currency?: string; avatar?: string; members?: number; recent: { text: string; at: string; group: string }[] };
export function HomeDash({ groups, username, avatar, scope, onTodo, onOpen, onCreate, onJoin, onAll, onProfile, onStats }: { groups: SavedGroup[]; username?: string; avatar?: string | null; scope: string; onTodo: (slug: string, kind: TodoKind) => void; onOpen: (g: SavedGroup) => void; onCreate: () => void; onJoin: () => void; onAll: () => void; onProfile: () => void; onStats: () => void }) {
  const { c, t } = useUI();
  const tourRef = useTourRef(), tourScroll = useTourScroll("home");
  // Isti prijelomi kao web: od 1024 px desktop raspored, ispod toga mobilni (najviše 680 px u sredini).
  const wide = useWindowDimensions().width >= 1024;
  const [extra, setExtra] = useState<Record<string, Extra>>({});
  useEffect(() => {
    let live = true;
    const list = groups.filter((g) => !g.archived);
    const digest = (g: SavedGroup, snap: any): Extra => {
      const out: Extra = { lastAt: snap?.history?.[0]?.createdAt ?? "", todos: [], recent: [] };
      if (!snap?.group) return out;
      const me = g.participantId ?? snap.workflow?.people?.find((p: any) => p.mine && !p.inactive)?.id;
      const cur = snap.group.currency || g.currency || "EUR";
      out.currency = cur; out.avatar = snap.workflow?.avatar; out.members = snap.group.people?.length;
      out.balance = snap.settlements?.balances?.find((b: any) => b.id === me)?.balance;
      out.recent = (snap.history ?? []).slice(0, 3).map((h: any) => ({ text: h.message, at: h.createdAt, group: snap.group.name }));
      if (!me || snap.workflow?.archived) return out;
      // "Čeka tebe" prikazuje samo račune sa stavkama na kojima trebaš označiti svoje.
      for (const e of snap.group.expenses ?? []) {
        const items = e.items ?? [];
        if (!items.length || e.allocationComplete !== false) continue;
        if (items.some((i: any) => (i.shares ?? []).some((x: any) => x.personId === me))) continue;
        out.todos.push({ kind: "claim", slug: g.slug, title: t("Označi svoje stavke", "Mark your items"), sub: `${e.note || t("Račun", "Bill")} · ${snap.group.name} · ${money(Number(e.totalAmount), cur)}`, btn: t("Označi", "Mark") });
      }
      return out;
    };
    // Prvo spremljeni podaci (odmah i bez interneta), zatim svježi u pozadini — kao web.
    void Promise.all(list.map(async (g) => [g.slug, digest(g, await storage.read(`snapshot.${scope}.${g.slug}`, null))] as const))
      .then((all) => { if (live) setExtra((cur) => ({ ...Object.fromEntries(all), ...cur })); });
    void Promise.allSettled(list.map(async (g) => { const snap = await api.snapshot(g.slug); await storage.write(`snapshot.${scope}.${g.slug}`, snap); return [g.slug, digest(g, snap)] as const; }))
      .then((r) => { const ok = r.flatMap((x) => (x.status === "fulfilled" ? [x.value] : [])); if (live && ok.length) setExtra((cur) => ({ ...cur, ...Object.fromEntries(ok) })); });
    return () => { live = false; };
  }, [groups, scope]);
  const active = groups.filter((g) => !g.archived);
  const sorted = [...active].sort((a, b) => (extra[b.slug]?.lastAt ?? "").localeCompare(extra[a.slug]?.lastAt ?? ""));
  const todos = active.flatMap((g) => extra[g.slug]?.todos ?? []).slice(0, 5);
  const bal = (g: SavedGroup) => extra[g.slug]?.balance ?? g.balance;
  const owed = active.reduce((a, g) => a + Math.max(bal(g) ?? 0, 0), 0);
  const owe = active.reduce((a, g) => a + Math.max(-(bal(g) ?? 0), 0), 0);
  const recent = active.flatMap((g) => extra[g.slug]?.recent ?? []).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 4);
  const total = owed - owe;
  const h = new Date().getHours();
  const greet = h < 11 ? t("Dobro jutro", "Good morning") : h < 18 ? t("Dobar dan", "Good afternoon") : t("Dobra večer", "Good evening");
  const raw = (username || "").split("_")[0], name = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : "";
  const head = (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
      <Txt bold size={28} style={{ letterSpacing: -0.84, lineHeight: 36, flex: 1 }}>{greet}{name ? ", " + name : ""}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={t("Profil", "Profile")} onPress={onProfile} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: c.tint, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
        {avatar ? <Image source={{ uri: avatar }} style={{ width: 48, height: 48 }} /> : <Txt bold size={18}>{(username || "?").charAt(0).toUpperCase()}</Txt>}
      </Pressable>
    </View>
  );
  const hero = (
    <View ref={tourRef("home.hero")} collapsable={false} style={{ backgroundColor: c.hero, borderRadius: 28, padding: 22, gap: 14 }}>
      {active.length > 0 && <StatsButton onPress={onStats} tref={tourRef("home.stats")} />}
      <View style={{ paddingRight: active.length ? 112 : 0 }}>
        <Text style={{ color: "rgba(255,255,255,0.9)", fontSize: 13, lineHeight: 18 }}>{t("Ukupni saldo u svim grupama", "Total balance across groups")}</Text>
      </View>
      <Text style={{ color: "#fff", fontSize: 43, lineHeight: 47, fontWeight: "800", letterSpacing: -1.7, marginTop: -12 }}>{total > 0.004 ? "+" : ""}{money(total)}</Text>
      <View style={{ flexDirection: "row", gap: 12 }}>
        {[[t("Duguju ti", "You are owed"), owed, c.success], [t("Ti duguješ", "You owe"), owe, c.debt]].map(([l, v, col]) => (
          <View key={String(l)} style={{ flex: 1, backgroundColor: c.card, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14 }}>
            <Txt muted size={13}>{String(l)}</Txt>
            <Text style={{ color: String(col), fontSize: 18, lineHeight: 25, fontWeight: "800" }}>{money(Number(v))}</Text>
          </View>
        ))}
      </View>
    </View>
  );
  const heroDesk = (
    <View ref={tourRef("home.hero")} collapsable={false} style={{ backgroundColor: c.hero, borderRadius: 32, paddingVertical: 28, paddingHorizontal: 32, flexDirection: "row", alignItems: "flex-end", gap: 16 }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: "#fff", opacity: 0.95, fontSize: 15, lineHeight: 21 }}>{greet}{name ? ", " + name : ""}</Text>
        <Text style={{ color: "rgba(255,255,255,0.9)", fontSize: 13, lineHeight: 18 }}>{t("Ukupni saldo u svim grupama", "Total balance across groups")}</Text>
        <Text style={{ color: "#fff", fontSize: 56, lineHeight: 64, fontWeight: "800", letterSpacing: -2.2, marginBottom: 10 }}>{total > 0.004 ? "+" : ""}{money(total)}</Text>
        <View style={{ flexDirection: "row", gap: 12 }}>
          {[[t("Duguju ti", "You are owed"), owed, c.success], [t("Ti duguješ", "You owe"), owe, c.debt]].map(([l, v, col]) => (
            <View key={String(l)} style={{ minWidth: 106, backgroundColor: c.card, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14 }}>
              <Txt muted size={13}>{String(l)}</Txt>
              <Text style={{ color: String(col), fontSize: 18, lineHeight: 25, fontWeight: "800" }}>{money(Number(v))}</Text>
            </View>
          ))}
        </View>
      </View>
      <Pressable accessibilityRole="link" onPress={onCreate} style={({ pressed }) => ({ height: 52, paddingHorizontal: 28, borderRadius: 26, backgroundColor: c.card, justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
        <Txt bold size={15} style={{ color: c.accent, fontWeight: "800" }}>+ {t("Nova grupa", "New group")}</Txt>
      </Pressable>
      {active.length > 0 && <StatsButton onPress={onStats} tref={tourRef("home.stats")} />}
    </View>
  );
  const todoBlock = todos.length ? (
    <View ref={tourRef("home.todo")} collapsable={false} style={{ gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Txt bold size={20} style={{ letterSpacing: -0.4 }}>{t("Čeka tebe", "Waiting for you")}</Txt>
        <View style={{ minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 7, backgroundColor: c.tint, alignItems: "center", justifyContent: "center" }}><Txt bold size={12} style={{ color: c.accent }}>{todos.length}</Txt></View>
      </View>
      <View style={[shadow, { backgroundColor: c.card, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 4 }]}>
        {todos.map((x, i) => (
          <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${x.title}: ${x.sub}`} onPress={() => onTodo(x.slug, x.kind)} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: c.tint }}><Receipt size={20} color={c.accent} /></View>
            <View style={{ flex: 1, minWidth: 0 }}><Txt bold>{x.title}</Txt><Txt muted size={12}>{x.sub}</Txt></View>
            <View ref={i === 0 ? tourRef("home.todoBtn") : undefined} collapsable={false} style={{ height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: c.tint, justifyContent: "center" }}><Txt bold size={13} style={{ color: c.accent }}>{x.btn}</Txt></View>
          </Pressable>
        ))}
      </View>
    </View>
  ) : null;
  const groupRow = (g: SavedGroup) => {
    const b = bal(g), x = extra[g.slug];
    return (
      <Pressable key={g.slug} accessibilityRole="button" accessibilityLabel={`${t("Otvori grupu", "Open group")} ${g.name}`} onPress={() => onOpen(g)}
        style={({ pressed }) => [shadow, { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: c.card, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, opacity: pressed ? 0.8 : 1 }, wide && { flexWrap: "wrap", width: "48.9%", rowGap: 10 }]}>
        <GroupTile avatar={x?.avatar ?? g.avatar} name={g.name} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt bold size={17} style={{ fontWeight: "800" }}>{g.name}</Txt>
          {(x?.members ?? g.memberCount) !== undefined && <Txt muted size={14}>{x?.members ?? g.memberCount} {t("sudionika", "members")}</Txt>}
        </View>
        {b !== undefined && (
          <View style={wide ? { width: "100%" } : { alignItems: "flex-end" }}>
            <Txt muted size={13}>{Math.abs(b) < 0.005 ? t("podmireno", "settled") : b > 0 ? t("duguju ti", "you are owed") : t("duguješ", "you owe")}</Txt>
            <Text style={{ fontSize: 18, lineHeight: 25, fontWeight: "800", color: Math.abs(b) < 0.005 ? c.ink : b > 0 ? c.success : c.debt }}>{money(Math.abs(b), x?.currency ?? g.currency)}</Text>
          </View>
        )}
      </Pressable>
    );
  };
  const empty = (
    <View style={[shadow, { alignItems: "center", gap: 8, paddingVertical: 26, paddingHorizontal: 20, borderRadius: 24, backgroundColor: c.card }]}>
      <View style={{ width: 60, height: 60, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: c.tint, marginBottom: 4 }}><UsersRound size={30} color={c.accent} /></View>
      <Txt bold size={18} style={{ textAlign: "center", fontWeight: "800" }}>{t("Napravi svoju prvu grupu", "Create your first group")}</Txt>
      <Txt muted size={14} style={{ textAlign: "center", maxWidth: 380 }}>{t("Grupa je mjesto gdje ekipa dijeli troškove — za stan, put ili večeru. Ili se pridruži grupi kodom od prijatelja.", "A group is where friends split costs — for a flat, a trip or a dinner. Or join a friend's group with a code.")}</Txt>
      <View style={{ width: "100%", gap: 10, marginTop: 10 }}>
        <BigButton label={t("Napravi grupu", "Create a group")} onPress={onCreate} icon={<Plus size={18} color={c.onAccent} />} />
        <BigButton secondary label={t("Pridruži se kodom", "Join with a code")} onPress={onJoin} />
      </View>
    </View>
  );
  const groupsBlock = (
    <View>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6, marginBottom: 10 }}>
        <Txt bold size={20} style={{ letterSpacing: -0.4, fontWeight: "800" }}>{t("Tvoje grupe", "Your groups")}</Txt>
        {active.length > 0 && <Pressable accessibilityRole="link" onPress={onAll} hitSlop={10}><Txt bold size={14} style={{ color: c.accent }}>{t("Sve", "All")}</Txt></Pressable>}
      </View>
      {active.length ? (
        <View ref={tourRef("home.groups")} collapsable={false} style={wide ? { flexDirection: "row", flexWrap: "wrap", gap: 12 } : { gap: 10 }}>{sorted.slice(0, 3).map(groupRow)}</View>
      ) : empty}
      {active.length > 3 && (
        <Pressable accessibilityRole="link" onPress={onAll} style={{ padding: 10, alignItems: "center" }}><Txt bold style={{ color: c.accent, fontWeight: "800" }}>{t("Sve", "All")} ({active.length})</Txt></Pressable>
      )}
      {active.length > 0 && <View style={{ marginTop: 12 }}><BigButton white label={t("Pridruži se grupi", "Join a group")} onPress={onJoin} /></View>}
    </View>
  );
  const recentBlock = recent.length ? (
    <View style={{ gap: 10 }}>
      <Txt bold size={20} style={{ letterSpacing: -0.4, fontWeight: "800" }}>{t("Nedavno", "Recent")}</Txt>
      <View style={[shadow, { backgroundColor: c.card, borderRadius: 20, paddingHorizontal: 16, paddingVertical: 4 }]}>
        {recent.map((r, i) => (
          <View key={i} style={{ paddingVertical: 12, borderTopWidth: i ? 1 : 0, borderColor: c.line, gap: 2 }}>
            <Txt size={15}>{r.text}</Txt>
            <Txt muted size={12}>{r.group}</Txt>
          </View>
        ))}
      </View>
    </View>
  ) : null;
  return (
    <ScrollView ref={tourScroll.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={wide ? { paddingVertical: 32, paddingHorizontal: 40 } : { paddingTop: 16, paddingHorizontal: 20, paddingBottom: 110 }}>
      <View ref={tourScroll.content} collapsable={false} style={{ gap: wide ? 24 : 18, width: "100%", maxWidth: wide ? 960 : 640, alignSelf: "center" }}>
      {wide ? (<>
        {heroDesk}
        {todoBlock}
        <View style={{ flexDirection: "row", gap: 32, alignItems: "flex-start" }}>
          <View style={{ flex: 1, minWidth: 0 }}>{groupsBlock}</View>
          {recentBlock && <View style={{ width: 320 }}>{recentBlock}</View>}
        </View>
      </>) : (<>{head}{hero}{todoBlock}{groupsBlock}{recentBlock}</>)}
      </View>
    </ScrollView>
  );
}
/** Velik zaobljeni gumb (52 px): ispunjen, svijetli ili bijeli sa sjenom. */
export function BigButton({ label, onPress, secondary = false, white = false, danger = false, outline = false, compact = false, icon, disabled = false }: { label: string; onPress: () => void; secondary?: boolean; white?: boolean; danger?: boolean; outline?: boolean; compact?: boolean; icon?: React.ReactNode; disabled?: boolean }) {
  const { c, busy } = useUI();
  const off = disabled || busy;
  const bg = white || outline ? c.card : secondary ? c.tint : danger ? c.debt : c.accent;
  const fg = white || secondary || outline ? (danger ? c.debt : c.accent) : c.onAccent;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: off }} disabled={off} onPress={onPress}
      style={({ pressed }) => [white && shadow, outline && { borderWidth: 2, borderColor: c.line }, { minHeight: compact ? 48 : 52, borderRadius: 999, paddingHorizontal: compact ? 10 : 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: bg, opacity: off ? 0.45 : pressed ? 0.8 : 1 }]}>
      {icon}
      <Text style={{ color: fg, fontSize: compact ? 14 : 15, fontWeight: "800", textAlign: "center" }}>{label}</Text>
    </Pressable>
  );
}
