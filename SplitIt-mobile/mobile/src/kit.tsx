import React from "react";
import { View, Pressable, Image } from "react-native";
import { Text } from "./font";
import {
  ArrowLeft, BriefcaseBusiness, Car, ChartColumn, House, PartyPopper, Plane, TreePalm, Users, UtensilsCrossed,
  Receipt, Utensils, Music, ShoppingBag, HeartPulse, type LucideIcon,
} from "lucide-react-native";
import { Txt, useUI } from "./ui";
import type { ThemeColors } from "./palettes";

/** Iznos kao na webu: 1.234,50 € (ili kod valute). */
export const money = (n: number, cur = "EUR") =>
  n.toLocaleString("hr-HR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + (cur === "EUR" ? "€" : cur);
export const signed = (n: number, cur = "EUR") => (n > 0.004 ? "+" : n < -0.004 ? "−" : "") + money(Math.abs(n), cur);

/** Oznake grupe spremaju se kao emoji (kompatibilno sa serverom), a prikazuju kao ikone — isto kao na webu. */
export const GROUP_ICONS: { value: string; Icon: LucideIcon; hr: string; en: string }[] = [
  { value: "👥", Icon: Users, hr: "Ekipa", en: "Crew" },
  { value: "🏠", Icon: House, hr: "Stan", en: "Home" },
  { value: "🍽️", Icon: UtensilsCrossed, hr: "Hrana", en: "Food" },
  { value: "✈️", Icon: Plane, hr: "Putovanje", en: "Trip" },
  { value: "🎉", Icon: PartyPopper, hr: "Zabava", en: "Party" },
  { value: "🏖️", Icon: TreePalm, hr: "Odmor", en: "Holiday" },
  { value: "🚗", Icon: Car, hr: "Auto", en: "Car" },
  { value: "💼", Icon: BriefcaseBusiness, hr: "Posao", en: "Work" },
];
const byValue = new Map(GROUP_ICONS.map((x) => [x.value, x.Icon]));
/** Pozadina pločice grupe: ista formula kao web (t0–t3 po prvom slovu imena). */
export const tileTone = (c: ThemeColors, name: string) =>
  [c.tint, c.peach, c.successTint, c.lavender || c.tint][(name || "?").charCodeAt(0) % 4];

export function GroupIcon({ avatar, name, size = 22, color }: { avatar?: string | null; name: string; size?: number; color?: string }) {
  const { c } = useUI();
  if (avatar && /^(data:image\/|https?:)/.test(avatar))
    return <Image source={{ uri: avatar }} style={{ width: "100%", height: "100%" }} accessibilityIgnoresInvertColors />;
  const Icon = avatar ? byValue.get(avatar) : undefined;
  if (Icon) return <Icon size={size} strokeWidth={2} color={color ?? c.ink} />;
  return <Txt bold size={Math.round(size * 0.9)} style={{ color: color ?? c.ink }}>{(name || "?").trim().charAt(0).toUpperCase()}</Txt>;
}
/** Kvadratna pločica s ikonom grupe (početna, popis grupa, zaglavlje grupe). */
export function GroupTile({ avatar, name, size = 52, radius = 16, icon = 22, accent = false }: { avatar?: string | null; name: string; size?: number; radius?: number; icon?: number; accent?: boolean }) {
  const { c } = useUI();
  return (
    <View style={{ width: size, height: size, borderRadius: radius, backgroundColor: accent ? c.tint : tileTone(c, name), alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
      <GroupIcon avatar={avatar} name={name} size={icon} color={accent ? c.accent : undefined} />
    </View>
  );
}

export type Category = "other" | "taxi" | "food" | "travel" | "home" | "fun" | "shopping" | "health";
const catIcons: Record<Category, LucideIcon> = { other: Receipt, taxi: Car, food: Utensils, travel: Plane, home: House, fun: Music, shopping: ShoppingBag, health: HeartPulse };
export const catLabel: Record<Category, [string, string]> = {
  other: ["Ostalo", "Other"], taxi: ["Taksi", "Taxi"], food: ["Hrana", "Food"], travel: ["Putovanje", "Travel"],
  home: ["Dom", "Home"], fun: ["Zabava", "Fun"], shopping: ["Kupovina", "Shopping"], health: ["Zdravlje", "Health"],
};
export function CategoryIcon({ category, size = 20, color }: { category?: string | null; size?: number; color?: string }) {
  const { c } = useUI();
  const Icon = catIcons[(category as Category) || "other"] || Receipt;
  return <Icon size={size} color={color ?? c.accent} strokeWidth={2} />;
}

/** Okrugli gumb "natrag" kao na webu (44 px, bijela podloga, sjena). */
export function BackButton({ onPress, label, chevron = false }: { onPress: () => void; label?: string; chevron?: boolean }) {
  const { c, t } = useUI();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label ?? t("Natrag", "Back")} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [shadow, { width: 44, height: 44, borderRadius: 22, backgroundColor: c.card, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 }]}>
      {/* Podstranice s naslovom u sredini koriste "‹" (kao web .zTop .zBack), grupa i statistika strelicu. */}
      {chevron ? <Text style={{ fontSize: 20, lineHeight: 24, color: c.ink, marginTop: -2 }}>{"\u2039"}</Text> : <ArrowLeft size={20} color={c.ink} />}
    </Pressable>
  );
}
/** Zaglavlje podstranice: natrag + (pločica) + naslov i podnaslov. */
export function SubHeader({ title, subtitle, onBack, tile }: { title: string; subtitle?: string; onBack?: () => void; tile?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      {onBack && <BackButton onPress={onBack} />}
      {tile}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Txt bold size={24} style={{ letterSpacing: -0.5, lineHeight: 28 }}>{title}</Txt>
        {!!subtitle && <Txt muted size={13}>{subtitle}</Txt>}
      </View>
    </View>
  );
}
/** Gumb "Statistika" za kut kartice salda (poluprozirna bijela pilula). */
export function StatsButton({ onPress, style, tref }: { onPress: () => void; style?: object; tref?: (n: any) => void }) {
  const { t } = useUI();
  return (
    <Pressable ref={tref} collapsable={false} accessibilityRole="button" accessibilityLabel={t("Statistika", "Statistics")} onPress={onPress} hitSlop={6}
      style={({ pressed }) => [{ position: "absolute", top: 14, right: 14, zIndex: 1, flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 12, borderRadius: 999, backgroundColor: pressed ? "rgba(255,255,255,0.25)" : "rgba(255,255,255,0.15)" }, style]}>
      <ChartColumn size={16} color="#fff" />
      <Text style={{ color: "#fff", fontSize: 13, fontWeight: "700" }}>{t("Statistika", "Statistics")}</Text>
    </Pressable>
  );
}
/** Mala pilula-gumb (kao .zPill na webu). */
export function Pill({ label, onPress, ghost = false, tone, icon, grow = false, small = false }: { label: string; onPress: () => void; ghost?: boolean; tone?: "danger"; icon?: React.ReactNode; grow?: boolean; small?: boolean }) {
  const { c, busy } = useUI();
  const fg = tone === "danger" ? c.debt : ghost ? c.muted : c.accent;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy} onPress={onPress} hitSlop={4}
      style={({ pressed }) => [{ minHeight: small ? 34 : 40, paddingHorizontal: 14, borderRadius: 20, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: ghost ? c.bg : tone === "danger" ? c.debtTint : c.tint, opacity: pressed ? 0.7 : 1 }, grow && { flexGrow: 1, flexBasis: 0 }]}>
      {icon}
      <Text style={{ color: fg, fontSize: small ? 12 : 13, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
}
/** Prekidač (switch) kao .zToggle. */
export function Toggle({ on, onChange, label, disabled }: { on: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  const { c } = useUI();
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: on, disabled }} disabled={disabled} onPress={() => onChange(!on)} hitSlop={8}
      style={{ width: 50, height: 30, borderRadius: 15, padding: 3, backgroundColor: on ? c.accent : c.line, opacity: disabled ? 0.5 : 1 }}>
      <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: "#fff", transform: [{ translateX: on ? 20 : 0 }] }} />
    </Pressable>
  );
}
export const shadow = { shadowColor: "#231E45", shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 2 }, elevation: 2 };
/** Bijela kartica s radijusom 22 i sjenom (osnovni panel novog dizajna). */
export function Panel({ children, style }: React.PropsWithChildren<{ style?: object }>) {
  const { c } = useUI();
  return <View style={[shadow, { backgroundColor: c.card, borderRadius: 22, padding: 18, gap: 14 }, style]}>{children}</View>;
}

/**
 * Širina i razmaci stranice kao na webu (.dMain .page):
 * desktop (od 1024 px) — 32/40 px razmaka, sadržaj najviše 960 px (postavke 600, unos računa 712, pridruživanje 480);
 * mobitel — 16/20 px, sadržaj najviše 640 px, dolje mjesta za donju traku.
 */
export type PageKind = "default" | "settings" | "editor" | "narrow";
export function pageStyle(width: number, kind: PageKind = "default", bottomBar = true) {
  const desk = width >= 1024;
  const pad = desk ? (kind === "editor" ? 24 : 40) : 20;
  const max = desk ? { default: 960, settings: 600, editor: 712, narrow: 480 }[kind] : kind === "narrow" ? 480 : 640;
  return { paddingTop: desk ? 32 : 16, paddingHorizontal: pad, paddingBottom: desk ? 32 : bottomBar ? 110 : 32, width: "100%" as const, maxWidth: max + pad * 2, alignSelf: "center" as const };
}
