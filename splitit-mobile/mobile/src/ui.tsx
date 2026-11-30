import React, { createContext, useContext } from "react";
import { View, Pressable, StyleSheet, ActivityIndicator, RefreshControl, useWindowDimensions } from "react-native";
import { ScrollView } from "./keyboard";
import { Text, TextInput } from "./font";
import Svg, { Path, Circle } from "react-native-svg";
import {getColors, DEFAULT_PALETTE, type ThemeColors} from './palettes';
export const light: ThemeColors = getColors(DEFAULT_PALETTE, false);
export const dark: ThemeColors = getColors(DEFAULT_PALETTE, true);
export const UI = createContext({
  c: light,
  t: (hr: string, en: string) => hr,
  busy: false,
});
export const useUI = () => useContext(UI);
export function Txt({
  children,
  muted = false,
  size = 15,
  bold = false,
  style,
  numberOfLines,
}: React.PropsWithChildren<{
  muted?: boolean;
  size?: number;
  bold?: boolean;
  style?: any;
  numberOfLines?: number;
}>) {
  const { c } = useUI();
  return (
    <Text
      numberOfLines={numberOfLines}
      style={[
        {
          color: muted ? c.muted : c.ink,
          flexShrink: 1,
          fontSize: size,
          lineHeight: size * 1.4,
          // Kao web: veliki podebljani naslovi i iznosi su 800, ostalo podebljano 700.
          fontWeight: bold ? (size >= 18 ? "800" : "700") : "400",
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Card({
  children,
  style,
}: React.PropsWithChildren<{ style?: any }>) {
  const { c } = useUI();
  return (
    <View
      style={[s.card, { backgroundColor: c.card, borderColor: c.line }, style]}
    >
      {children}
    </View>
  );
}
export function Button({
  label,
  onPress,
  secondary = false,
  danger = false,
  disabled = false,
  icon,
  info = false,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  secondary?: boolean;
  danger?: boolean;
  disabled?: boolean;
  icon?: string;
  info?: boolean;
  compact?: boolean;
}) {
  const { c, busy } = useUI();
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        compact && {minHeight:44,paddingVertical:9,paddingHorizontal:16},
        {
          backgroundColor: info ? c.infoTint : secondary ? c.tint : danger ? c.danger : c.accent,
          opacity: off ? 0.4 : pressed ? 0.75 : 1,
        },
      ]}
    >
      {icon && <Icon name={icon} color={info ? c.info : secondary ? c.accent : c.onAccent} />}
      <Text
        style={{
          fontSize: compact ? 13 : 15,
          fontWeight: "800",
          color: info ? c.info : secondary ? c.accent : c.onAccent,
          textAlign: "center",
          flexShrink: 1,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function Field({
  label,
  value,
  onChange,
  secure = false,
  decimal = false,
  multiline = false,
  maxLength = 120,
  hideLabel = false,
  large = false,
}: {
  label: string;
  value: string;
  onChange: (s: string) => void;
  secure?: boolean;
  decimal?: boolean;
  multiline?: boolean;
  maxLength?: number;
  hideLabel?: boolean;
  large?: boolean;
}) {
  const { c, busy } = useUI();
  return (
    <View style={{ gap: 6 }}>
      {!hideLabel && <Txt size={13} bold>
        {label}
      </Txt>}
      <TextInput
        accessibilityLabel={label}
        editable={!busy}
        value={value}
        onChangeText={onChange}
        secureTextEntry={secure}
        keyboardType={decimal ? "decimal-pad" : "default"}
        autoCapitalize="none"
        autoCorrect={false}
        multiline={multiline}
        maxLength={maxLength}
        placeholderTextColor={c.muted}
        style={[
          s.input,
          {
            color: c.ink,
            backgroundColor: c.bg,
            borderColor: c.line,
            minHeight: multiline ? 76 : large ? 64 : 48,
            fontSize: large ? 30 : 16,
            fontWeight: large ? "700" : "400",
          },
        ]}
      />
    </View>
  );
}
export function Chip({
  label,
  selected,
  onPress,
  disabled = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { c, busy } = useUI();
  return (
    <Pressable
      accessibilityRole="checkbox"
      aria-checked={selected}
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled: disabled || busy }}
      disabled={disabled || busy}
      onPress={onPress}
      style={[
        s.chip,
        {maxWidth:"100%"},
        {
          borderColor: selected ? c.accent : c.line,
          backgroundColor: selected ? c.tint : c.card,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Txt size={13} bold={selected}>
        {selected ? "✓ " : ""}
        {label}
      </Txt>
    </Pressable>
  );
}
export function Page({
  children,
  refresh,
  refreshing = false,wide=false,
}: React.PropsWithChildren<{ refresh?: () => void; refreshing?: boolean;wide?:boolean }>) {
  const { c } = useUI();
  const w = useWindowDimensions().width;
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="never"
      automaticallyAdjustContentInsets={false}
      refreshControl={
        refresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={c.accent}
          />
        ) : undefined
      }
      contentContainerStyle={[s.page,wide&&{maxWidth:1160},w>=1024&&{paddingHorizontal:28,paddingTop:20,gap:16}]}
    >
      {children}
    </ScrollView>
  );
}
export function Heading({
  title,
  subtitle,
}: {
  title: string;
  subtitle?: string;
}) {
  return (
    <View style={{ gap: 4, marginBottom: 4 }}>
      <Txt size={24} bold>
        {title}
      </Txt>
      {subtitle && <Txt muted>{subtitle}</Txt>}
    </View>
  );
}
export function Loading() {
  const { c } = useUI();
  return <ActivityIndicator color={c.accent} />;
}
export function Icon({
  name,
  color,
  size = 22,
}: {
  name: string;
  color: string;
  size?: number;
}) {
  const paths: Record<string, string> = {
    taxi: "M3 10l2-6h14l2 6v9H3z M3 11h18 M6 15h2 M16 15h2 M7 4V2h10v2 M5 19v3 M19 19v3",
    food: "M4 3v6a3 3 0 0 0 6 0V3 M7 3v19 M19 3v19 M19 3c-5 3-5 10 0 10",
    travel: "M3 10l8 2 7-9 3 1-5 10 5 4-1 2-7-3-5 4-2-1 3-5-6-3z",
    fun: "M9 18V5l11-2v13 M9 8l11-2 M9 18a3 3 0 1 0-3 3 3 3 0 0 0 3-3 M20 16a3 3 0 1 0-3 3 3 3 0 0 0 3-3",
    shopping: "M4 7h16l1 14H3z M8 7V5a4 4 0 0 1 8 0v2",
    health: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
    gallery: "M3 3h18v18H3z M3 17l6-6 4 4 3-3 5 5 M8 7h.01",
    home: "M3 10 12 3 21 10 M5 9v12h5v-7h4v7h5V9",
    groups:
      "M3 21v-3a5 5 0 0 1 10 0v3 M16 13a5 5 0 0 1 5 5v3 M8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M17 4a3 3 0 0 1 0 6",
    settings: "M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6",
    plus: "M12 5v14 M5 12h14",
    back: "M15 5 8 12l7 7",
    receipt: "M5 3v18l3-2 4 2 4-2 3 2V3l-3 2-4-2-4 2z M8 9h8 M8 13h8",
    user: "M4 21a8 8 0 0 1 16 0 M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
    camera: "M3 7h5l2-3h4l2 3h5v13H3z M12 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8",
    share: "M12 16V3 M7 8l5-5 5 5 M5 12v9h14v-9",
    check: "M5 12l4 4L19 6",
    activity: "M3 12h4l3-8 4 16 3-8h4",
    scan: "M4 8V6a2 2 0 0 1 2-2h2 M16 4h2a2 2 0 0 1 2 2v2 M20 16v2a2 2 0 0 1-2 2h-2 M8 20H6a2 2 0 0 1-2-2v-2 M8 9h8 M8 12h8 M8 15h5",
    pen: "M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
    payment: "M7 17 17 7 M8 7h9v9",
    close: "M6 6l12 12 M18 6 6 18",
  };
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name] ? (
        <Path d={paths[name]} />
      ) : (
        <Circle cx="12" cy="12" r="8" />
      )}
    </Svg>
  );
}
export const s = StyleSheet.create({
  page: {
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 24,
    gap: 12,
    width: "100%",
    maxWidth: 680,
    alignSelf: "center",
  },
  card: { padding: 16, borderWidth: 0, borderRadius: 24, gap: 10, shadowColor: "#231E45", shadowOpacity: 0.07, shadowRadius: 16, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  button: {
    minHeight: 52,
    overflow:"hidden",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  input: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderRadius: 22,
    justifyContent: "center",
  },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  between: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
});

/** Na širokim ekranima (≥900 px) raspoređuje djecu u dva stupca umjesto jednog razvučenog. */
export function Cols({ children, min = 340, gap = 14 }: React.PropsWithChildren<{ min?: number; gap?: number }>) {
  const w = useWindowDimensions().width;
  if (w < 900) return <>{children}</>;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap, alignItems: "flex-start" }}>
      {React.Children.map(children, (ch) => (ch ? <View style={{ flexBasis: min, flexGrow: 1, flexShrink: 1, minWidth: 0 }}>{ch}</View> : null))}
    </View>
  );
}
