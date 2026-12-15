import React, { forwardRef, useRef } from "react";
import { setInputFocused, useRevealInput } from "./keyboard";
import { StyleSheet, Text as RNText, TextInput as RNTextInput, type TextInputProps, type TextProps } from "react-native";
// Samo debljine koje aplikacija koristi (paket ima 16 datoteka; ovako u aplikaciju ulazi 5).
import { PlusJakartaSans_400Regular } from "@expo-google-fonts/plus-jakarta-sans/400Regular";
import { PlusJakartaSans_500Medium } from "@expo-google-fonts/plus-jakarta-sans/500Medium";
import { PlusJakartaSans_600SemiBold } from "@expo-google-fonts/plus-jakarta-sans/600SemiBold";
import { PlusJakartaSans_700Bold } from "@expo-google-fonts/plus-jakarta-sans/700Bold";
import { PlusJakartaSans_800ExtraBold } from "@expo-google-fonts/plus-jakarta-sans/800ExtraBold";

/**
 * Isti font kao web (Plus Jakarta Sans). Na mobitelu svaka debljina je zasebna datoteka fonta,
 * pa se fontWeight iz stila pretvara u odgovarajuću obitelj (inače Android/iOS ne nađu debljinu).
 */
export const FONTS = {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
};
const family = (weight: unknown) => {
  const w = weight === "bold" ? 700 : Number(weight) || 400;
  if (w >= 800) return "PlusJakartaSans_800ExtraBold";
  if (w >= 700) return "PlusJakartaSans_700Bold";
  if (w >= 600) return "PlusJakartaSans_600SemiBold";
  if (w >= 500) return "PlusJakartaSans_500Medium";
  return "PlusJakartaSans_400Regular";
};
const withFont = (style: TextProps["style"]) => {
  const flat = StyleSheet.flatten(style) ?? {};
  if (flat.fontFamily) return style;
  // Debljina je već u datoteci fonta; ostavljen fontWeight bi na webu dao umjetno podebljanje.
  return [style, { fontFamily: family(flat.fontWeight), fontWeight: "normal" as const }];
};

export const Text = forwardRef<React.ComponentRef<typeof RNText>, TextProps>(function Text(props, ref) {
  return <RNText ref={ref} {...props} style={withFont(props.style)} />;
});
export const TextInput = forwardRef<React.ComponentRef<typeof RNTextInput>, TextInputProps>(function TextInput(props, ref) {
  const scroll = useRevealInput();
  const inner = useRef<React.ComponentRef<typeof RNTextInput> | null>(null);
  return (
    <RNTextInput
      {...props}
      ref={(r) => { inner.current = r; if (typeof ref === "function") ref(r); else if (ref) ref.current = r; }}
      style={withFont(props.style)}
      // Polje u koje se piše pomakne se iznad tipkovnice; donja traka se skriva dok se piše.
      onFocus={(e) => { setInputFocused(true); scroll?.reveal(inner.current); props.onFocus?.(e); }}
      onBlur={(e) => { setInputFocused(false); props.onBlur?.(e); }}
    />
  );
});
