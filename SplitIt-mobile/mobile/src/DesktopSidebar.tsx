import { useTourRef } from "./Tour";
import React, { useState } from "react";
import { View, Pressable, Image } from "react-native";
import { ScrollView } from "./keyboard";
import { Plus } from "lucide-react-native";
import { Txt, useUI } from "./ui";
import { GroupIcon } from "./kit";
import type { SavedGroup } from "./storage";

type Destination = "home" | "groups" | "settings" | "plans" | "create" | "account";

/** Bočni izbornik na širokom ekranu — isti kao web (.dSide): logo, "Dodaj trošak", izbornik, grupe, korisnik. */
export function DesktopSidebar({ screen, navigate, onAdd, groups = [], currentSlug, user, avatar, onOpenGroup }: {
  screen: string;
  navigate: (id: Destination) => void;
  onAdd?: () => void;
  groups?: SavedGroup[];
  currentSlug?: string;
  user?: { username?: string } | null;
  avatar?: string | null;
  onOpenGroup?: (slug: string) => void;
}) {
  const { c, t, busy } = useUI();
  const tourRef = useTourRef();
  const [hover, setHover] = useState<string | null>(null);
  const onGroup = ["group", "expense", "groupStats"].includes(screen);
  const active = screen === "plans" ? "plans" : screen === "account" ? "settings" : ["groups", "group", "expense", "groupStats"].includes(screen) ? "groups" : screen;
  const saved = groups.filter((g) => !g.archived).slice(0, 8);
  const row = (id: Destination, label: string) => {
    const on = active === id;
    return (
      <Pressable key={id} ref={id === "settings" ? tourRef("nav.profile") : undefined} collapsable={false} accessibilityRole="link" accessibilityLabel={label}
        accessibilityState={{ selected: on, disabled: busy }} disabled={busy} onHoverIn={() => setHover(id)} onHoverOut={() => setHover(null)} onPress={() => navigate(id)}
        style={{ paddingVertical: 13, paddingHorizontal: 14, borderRadius: 14, backgroundColor: on || hover === id ? c.tint : "transparent" }}>
        <Txt size={17} style={{ fontWeight: "700", lineHeight: 24, color: on ? c.accent : c.muted }}>{label}</Txt>
      </Pressable>
    );
  };
  const small = (label: string, extra?: object) => (
    <Txt size={12} muted style={[{ fontWeight: "700", letterSpacing: 1.7, marginHorizontal: 14, marginBottom: 6 }, extra]}>{label}</Txt>
  );
  return (
    <View style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 250, borderRightWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingVertical: 24, paddingHorizontal: 16 }}>
      <Pressable accessibilityRole="link" accessibilityLabel={t("Početna", "Home")} onPress={() => navigate("home")}
        style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: c.accent, alignItems: "center", justifyContent: "center", marginBottom: 16 }}>
        <Txt size={22} style={{ fontWeight: "800", color: c.onAccent }}>÷</Txt>
      </Pressable>
      {onAdd && (
        <Pressable ref={tourRef("nav.add")} collapsable={false} accessibilityRole="button" disabled={busy} onPress={onAdd}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 48, borderRadius: 24, backgroundColor: c.accent, marginTop: 24, marginBottom: 14, opacity: pressed ? 0.85 : 1 })}>
          <Plus size={18} color={c.onAccent} />
          <Txt bold size={15} style={{ color: c.onAccent, fontWeight: "800" }}>{t("Dodaj trošak", "Add expense")}</Txt>
        </Pressable>
      )}
      {small(t("IZBORNIK", "MENU"))}
      <View style={{ gap: 6 }}>
        {row("home", t("Početna", "Home"))}
        {row("groups", t("Grupe", "Groups"))}
        {row("settings", t("Postavke", "Settings"))}
        {row("plans", t("Pretplate", "Subscriptions"))}
      </View>
      {saved.length > 0 && (
        <View style={{ flexShrink: 1, minHeight: 0, marginTop: 18 }}>
          {small(t("Grupe", "Groups"))}
          <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 2 }}>
            {saved.map((g, k) => {
              const on = onGroup && currentSlug === g.slug, key = "g:" + g.slug;
              return (
                <Pressable key={g.slug} accessibilityRole="link" accessibilityLabel={g.name} onHoverIn={() => setHover(key)} onHoverOut={() => setHover(null)} onPress={() => onOpenGroup?.(g.slug)}
                  style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 42, paddingHorizontal: 10, borderRadius: 12, backgroundColor: on || hover === key ? c.tint : "transparent" }}>
                  <View style={{ width: 28, height: 28, borderRadius: 8, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: [c.tint, c.peach, c.successTint, c.lavender ?? c.tint][(g.name.charCodeAt(0) || 0) % 4] }}>
                    <GroupIcon avatar={g.avatar} name={g.name} size={15} color={c.ink} />
                  </View>
                  <Txt size={14} numberOfLines={1} style={{ flex: 1, fontWeight: on ? "800" : "600" }}>{g.name}</Txt>
                </Pressable>
              );
            })}
            <Pressable accessibilityRole="link" onPress={() => navigate("create")} style={{ minHeight: 42, justifyContent: "center", paddingHorizontal: 10 }}>
              <Txt size={13} style={{ color: c.accent, fontWeight: "700" }}>+ {t("Napravi novu grupu", "Create a new group")}</Txt>
            </Pressable>
          </ScrollView>
        </View>
      )}
      <Pressable accessibilityRole="link" onPress={() => navigate(user ? "settings" : "account")} style={{ marginTop: "auto", paddingTop: 12, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 46, height: 46, borderRadius: 23, overflow: "hidden", backgroundColor: c.tint, alignItems: "center", justifyContent: "center" }}>
          {avatar ? <Image source={{ uri: avatar }} style={{ width: 46, height: 46 }} /> : <Txt size={18} style={{ fontWeight: "800" }}>{(user?.username || "?").charAt(0).toUpperCase()}</Txt>}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt size={17} numberOfLines={1} style={{ fontWeight: "700" }}>{user?.username || t("Prijava", "Sign in")}</Txt>
          <Txt muted size={12}>{t("Besplatno", "Free")}</Txt>
        </View>
      </Pressable>
    </View>
  );
}
