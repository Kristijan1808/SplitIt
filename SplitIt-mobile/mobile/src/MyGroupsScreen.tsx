import React, { useEffect, useState } from "react";
import { View, Pressable, Platform, useWindowDimensions } from "react-native";
import { ScrollView } from "./keyboard";
import { Text, TextInput } from "./font";
import { Search, X } from "lucide-react-native";
import { Txt, useUI } from "./ui";
import { storage, type SavedGroup } from "./storage";
import { api } from "./api";
import { GroupTile, money, shadow, pageStyle } from "./kit";
import { BigButton } from "./HomeDash";

type Info = { balance?: number; currency?: string; avatar?: string; members?: number; lastAt: string };
/** Moje grupe kao na webu: dva gumba, (pretraga kad ima više od 3), popis grupa sa saldom. */
export function MyGroupsScreen({ groups, scope, onOpen, onCreate, onJoin, onRemove }: { groups: SavedGroup[]; scope: string; onOpen: (g: SavedGroup) => void; onCreate: () => void; onJoin: () => void; onRemove?: (g: SavedGroup) => void }) {
  const { c, t } = useUI();
  const width = useWindowDimensions().width, desk = width >= 1024; // web: tri stupca od 1024 px
  const [info, setInfo] = useState<Record<string, Info>>({});
  const [q, setQ] = useState("");
  useEffect(() => {
    let live = true;
    const digest = (g: SavedGroup, s: any): Info => {
      const me = g.participantId ?? s?.workflow?.people?.find((p: any) => p.mine && !p.inactive)?.id;
      return { balance: s?.settlements?.balances?.find((b: any) => b.id === me)?.balance ?? g.balance, currency: s?.group?.currency ?? g.currency, avatar: s?.workflow?.avatar ?? g.avatar, members: s?.group?.people?.length ?? g.memberCount, lastAt: s?.history?.[0]?.createdAt ?? "" };
    };
    // Prvo spremljeni podaci, zatim svježi u pozadini (kao web).
    void Promise.all(groups.map(async (g) => [g.slug, digest(g, await storage.read(`snapshot.${scope}.${g.slug}`, null))] as const))
      .then((all) => { if (live) setInfo((cur) => ({ ...Object.fromEntries(all), ...cur })); });
    void Promise.allSettled(groups.map(async (g) => { const s = await api.snapshot(g.slug); await storage.write(`snapshot.${scope}.${g.slug}`, s); return [g.slug, digest(g, s)] as const; }))
      .then((r) => { const ok = r.flatMap((x) => (x.status === "fulfilled" ? [x.value] : [])); if (live && ok.length) setInfo((cur) => ({ ...cur, ...Object.fromEntries(ok) })); });
    return () => { live = false; };
  }, [groups, scope]);
  const sorted = [...groups].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || Number(!!a.archived) - Number(!!b.archived) || (info[b.slug]?.lastAt ?? "").localeCompare(info[a.slug]?.lastAt ?? ""));
  const shown = sorted.filter((g) => g.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[pageStyle(width), { gap: 12 }]}>
      <Txt bold size={30} style={{ fontWeight: "800", letterSpacing: -0.9, lineHeight: 39 }}>{t("Moje grupe", "My groups")}</Txt>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}><BigButton compact label={t("Izradi grupu", "Create group")} onPress={onCreate} /></View>
        <View style={{ flex: 1 }}><BigButton compact outline label={t("Pridruži se kodom", "Join with a code")} onPress={onJoin} /></View>
      </View>
      {groups.length > 3 && (
        <View style={[shadow, { height: 48, borderRadius: 24, backgroundColor: c.card, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14 }]}>
          <Search size={18} color={c.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder={t("Traži grupe", "Search groups")} placeholderTextColor={c.muted} accessibilityLabel={t("Traži grupe", "Search groups")}
            style={{ flex: 1, height: 48, fontSize: 15, color: c.ink, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}) }} />
        </View>
      )}
      {!groups.length ? (
        <View style={[shadow, { backgroundColor: c.card, borderRadius: 22, padding: 18 }]}><Txt muted>{t("Nema spremljenih grupa.", "No saved groups.")}</Txt></View>
      ) : <View style={desk ? { flexDirection: "row", flexWrap: "wrap", gap: 12 } : { gap: 12 }}>{shown.map((g) => {
        const o = info[g.slug], b = o?.balance;
        return (
          <View key={g.slug} style={desk ? { width: "32.4%" } : undefined}>
            <Pressable accessibilityRole="button" accessibilityLabel={`${t("Otvori", "Open")} ${g.name}`} onPress={() => onOpen(g)}
              style={({ pressed }) => [shadow, { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: c.card, borderRadius: 20, paddingVertical: 14, paddingHorizontal: 16, opacity: pressed ? 0.8 : g.archived ? 0.6 : 1 }, desk && { flexWrap: "wrap", rowGap: 10 }]}>
              <GroupTile avatar={o?.avatar} name={g.name} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Txt bold size={17} style={{ fontWeight: "800" }}>{g.name}</Txt>
                <Txt muted size={14}>{o?.members !== undefined ? `${o.members} ${t("članova", "members")}` : g.code ? `${t("Kod", "Code")}: ${g.code}` : ""}{g.archived ? ` · ${t("arhivirana", "archived")}` : ""}</Txt>
              </View>
              {b !== undefined && <Text style={{ width: desk ? "100%" : undefined, fontSize: 18, fontWeight: "800", color: Math.abs(b) < 0.005 ? c.muted : b > 0 ? c.success : c.debt }}>{Math.abs(b) < 0.005 ? "" : b > 0 ? "+" : "−"}{money(Math.abs(b), o?.currency)}</Text>}
            </Pressable>
            {onRemove && (
              <Pressable accessibilityRole="button" accessibilityLabel={`${t("Ukloni s ovog uređaja", "Remove from this device")}: ${g.name}`} onPress={() => onRemove(g)} hitSlop={8}
                style={[shadow, { position: "absolute", top: -6, right: -6, width: 26, height: 26, borderRadius: 13, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }]}>
                <X size={14} strokeWidth={2.5} color={c.muted} />
              </Pressable>
            )}
          </View>
        );
      })}</View>}
    </ScrollView>
  );
}
