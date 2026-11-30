import React, { useEffect, useRef } from "react";
import { Animated, Easing, View, Pressable } from "react-native";
import { Activity, House, Plus, User, Users } from "lucide-react-native";
import { Txt, useUI } from "./ui";
import { useTourRef } from "./Tour";
export type TabId = "home" | "groups" | "activity" | "settings";
/** Donja navigacija (ista kao web .dTabs): Početna / Grupe / okrugli "+" / Aktivnost / Profil. */
export function BottomTabs({ active, onNavigate, onAdd, bottomInset, open = false }: { active: string; onNavigate: (id: TabId) => void; onAdd: () => void; bottomInset: number; open?: boolean }) {
  const { c, t, busy } = useUI();
  const tourRef = useTourRef();
  // "+" se okrene u "×" dok je otvoreno brzo dodavanje (kao na webu).
  const turn = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(turn, { toValue: open ? 1 : 0, duration: 280, easing: Easing.bezier(0.2, 0.8, 0.2, 1), useNativeDriver: true }).start();
  }, [open]);
  const tab = (id: TabId, Icon: typeof House, label: string) => {
    const on = active === id || (id === "groups" && active === "group");
    return (
      <Pressable key={id} ref={id === "activity" ? tourRef("nav.activity") : id === "settings" ? tourRef("nav.profile") : undefined} collapsable={false} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: on, disabled: busy }} disabled={busy} onPress={() => onNavigate(id)} style={{ flex: 1, paddingVertical: 6, alignItems: "center", gap: 3 }}>
        <View style={{ width: 44, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.tint : "transparent" }}>
          <Icon size={21} color={on ? c.accent : c.muted} />
        </View>
        <Txt size={11} bold style={{ color: on ? c.accent : c.muted, lineHeight: 14 }}>{label}</Txt>
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", backgroundColor: c.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingBottom: Math.max(bottomInset, 10), paddingHorizontal: 8, shadowColor: "#231E45", shadowOpacity: 0.08, shadowRadius: 20, shadowOffset: { width: 0, height: -4 }, elevation: 12 }}>
      {tab("home", House, t("Početna", "Home"))}
      {tab("groups", Users, t("Grupe", "Groups"))}
      <View style={{ width: 76, alignItems: "center" }}>
        <Pressable ref={tourRef("nav.add")} collapsable={false} accessibilityRole="button" accessibilityLabel={t("Dodaj trošak", "Add expense")} accessibilityState={{ expanded: open, disabled: busy }} disabled={busy} onPress={onAdd} style={({ pressed }) => ({ width: 60, height: 60, borderRadius: 30, borderWidth: 5, borderColor: c.bg, backgroundColor: c.accent, alignItems: "center", justifyContent: "center", marginTop: -30, transform: [{ scale: pressed ? 0.94 : 1 }], shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 8 })}>
          <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "45deg"] }) }] }}>
            <Plus size={28} color={c.onAccent} />
          </Animated.View>
        </Pressable>
      </View>
      {tab("activity", Activity, t("Aktivnost", "Activity"))}
      {tab("settings", User, t("Profil", "Profile"))}
    </View>
  );
}
