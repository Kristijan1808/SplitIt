import React, { useEffect, useRef, useState } from "react";
import { Animated, BackHandler, Easing, Image, Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import { ScrollView } from "./keyboard";
import { ArrowUpRight, PenLine, ScanLine, X } from "lucide-react-native";
import { Txt, useUI } from "./ui";
import type { SavedGroup } from "./storage";
import { GroupIcon } from "./kit";
export type QuickKind = "scan" | "manual" | "pay";

const OPEN = Easing.bezier(0.2, 0.8, 0.2, 1), CLOSE = Easing.bezier(0.4, 0, 1, 1);

/**
 * Prozor koji otvara središnji "+" (isto kao web): izbor grupe pa skeniranje, ručni unos ili evidencija uplate.
 * Na mobitelu klizne odozdo iznad donje trake (a "+" postane "×"); na širokom ekranu se pojavi u sredini.
 * closing=true: odigra animaciju zatvaranja (roditelj ga ukloni nakon ~230 ms).
 */
export function QuickAdd({ groups, bottomInset, onPick, onCreate, onJoin, onClose, initialSlug, closing = false }: {
  groups: SavedGroup[]; bottomInset: number; initialSlug?: string; closing?: boolean;
  onPick: (slug: string, kind: QuickKind) => void; onCreate: () => void; onJoin: () => void; onClose: () => void;
}) {
  const { c, t } = useUI();
  const wide = useWindowDimensions().width >= 1024;
  const list = groups.filter((g) => !g.archived);
  const [slug, setSlug] = useState(list.find((g) => g.slug === initialSlug)?.slug ?? list[0]?.slug ?? "");
  const shade = useRef(new Animated.Value(0)).current, sheet = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.parallel([
      Animated.timing(shade, { toValue: 1, duration: 240, easing: Easing.ease, useNativeDriver: true }),
      Animated.timing(sheet, { toValue: 1, duration: wide ? 260 : 340, easing: OPEN, useNativeDriver: true }),
    ]).start();
  }, []);
  useEffect(() => {
    if (!closing) return;
    Animated.parallel([
      Animated.timing(shade, { toValue: 0, duration: 220, easing: Easing.ease, useNativeDriver: true }),
      Animated.timing(sheet, { toValue: 0, duration: 220, easing: CLOSE, useNativeDriver: true }),
    ]).start();
  }, [closing]);
  // Tipka "natrag" na Androidu zatvara prozor.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => { onClose(); return true; });
    return () => sub.remove();
  }, [onClose]);
  const big = (kind: QuickKind, Icon: typeof ScanLine, title: string, hint: string, primary: boolean) => (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: !slug }} disabled={!slug} onPress={() => onPick(slug, kind)}
      style={({ pressed }) => ({ flex: 1, minHeight: 128, borderRadius: 22, padding: 16, justifyContent: "space-between", gap: 16, backgroundColor: primary ? c.accent : c.card, opacity: !slug ? 0.5 : pressed ? 0.85 : 1 })}>
      <Icon size={30} color={primary ? c.onAccent : c.accent} />
      <View style={{ gap: 2 }}><Txt bold size={16} style={{ color: primary ? c.onAccent : c.ink }}>{title}</Txt><Txt bold size={12} style={{ color: primary ? c.onAccent : c.muted, fontWeight: "600" }}>{hint}</Txt></View>
    </Pressable>
  );
  const sheetMove = wide
    ? { opacity: sheet, transform: [{ scale: sheet.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1] }) }] }
    : { transform: [{ translateY: sheet.interpolate({ inputRange: [0, 1], outputRange: [560, 0] }) }] };
  return (
    <View style={[StyleSheet.absoluteFill, { justifyContent: wide ? "center" : "flex-end", alignItems: "center", padding: wide ? 24 : 0 }]} pointerEvents={closing ? "none" : "auto"}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(20,16,40,0.5)", opacity: shade }]}>
        <Pressable accessibilityLabel={t("Zatvori", "Close")} onPress={onClose} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.View accessibilityViewIsModal style={[{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderBottomLeftRadius: wide ? 28 : 0, borderBottomRightRadius: wide ? 28 : 0, paddingHorizontal: 20, paddingTop: 12, paddingBottom: wide ? 24 : 100 + Math.max(bottomInset, 10), gap: 12, width: "100%", maxWidth: 520 }, sheetMove]}>
        {!wide && <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: "center", marginBottom: -2 }} />}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Txt bold size={20}>{t("Dodaj trošak", "Add expense")}</Txt>
            <Txt muted size={13}>{list.length ? t("U koju grupu?", "Which group?") : t("Prvo napravi grupu ili se pridruži kodom.", "Create a group or join with a code first.")}</Txt>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={t("Zatvori", "Close")} onPress={onClose} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}>
            <X size={18} color={c.ink} />
          </Pressable>
        </View>
        {list.length ? (<>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, padding: 2 }} accessibilityRole="radiogroup">
            {list.map((g) => {
              const on = g.slug === slug;
              return (
                <Pressable key={g.slug} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => setSlug(g.slug)}
                  style={{ flexDirection: "row", alignItems: "center", gap: 8, height: 48, paddingLeft: 6, paddingRight: 14, borderRadius: 24, borderWidth: 2, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.tint : c.card, maxWidth: 230 }}>
                  {g.avatar && /^(data:|https?:)/.test(g.avatar)
                    ? <Image source={{ uri: g.avatar }} style={{ width: 34, height: 34, borderRadius: 17 }} />
                    : <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: on ? c.card : c.tint, alignItems: "center", justifyContent: "center" }}><GroupIcon avatar={g.avatar} name={g.name} size={18} /></View>}
                  <Txt bold size={14} numberOfLines={1} style={{ color: on ? c.ink : c.muted, fontWeight: on ? "800" : "700", flexShrink: 1 }}>{g.name}</Txt>
                </Pressable>
              );
            })}
          </ScrollView>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {big("scan", ScanLine, t("Skeniraj račun", "Scan bill"), t("Ekipa bira svoje stavke", "Everyone picks their items"), true)}
            {big("manual", PenLine, t("Upiši ručno", "Enter manually"), t("Iznos i tko je platio", "Amount and who paid"), false)}
          </View>
          <Pressable accessibilityRole="button" disabled={!slug} onPress={() => onPick(slug, "pay")} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.card, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 16, opacity: !slug ? 0.5 : pressed ? 0.85 : 1 })}>
            <ArrowUpRight size={22} color={c.accent} />
            <View style={{ flex: 1 }}><Txt bold>{t("Evidentiraj uplatu", "Record a payment")}</Txt><Txt muted size={12}>{t("Netko ti je vratio novac", "Someone paid you back")}</Txt></View>
            <Txt bold style={{ color: c.accent, fontWeight: "800" }}>›</Txt>
          </Pressable>
        </>) : (
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Pressable accessibilityRole="button" onPress={onCreate} style={{ flex: 1, minHeight: 128, borderRadius: 22, padding: 16, justifyContent: "flex-end", backgroundColor: c.accent }}><Txt bold size={16} style={{ color: c.onAccent }}>{t("Napravi grupu", "Create group")}</Txt></Pressable>
            <Pressable accessibilityRole="button" onPress={onJoin} style={{ flex: 1, minHeight: 128, borderRadius: 22, padding: 16, justifyContent: "flex-end", backgroundColor: c.card }}><Txt bold size={16}>{t("Pridruži se kodom", "Join with code")}</Txt></Pressable>
          </View>
        )}
      </Animated.View>
    </View>
  );
}
