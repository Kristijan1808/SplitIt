import React, { useEffect, useState } from "react";
import { View, Pressable, Image, Platform, useWindowDimensions } from "react-native";
import { ScrollView } from "./keyboard";
import { Text, TextInput } from "./font";
import { Camera, ChevronDown, ChevronRight, ImagePlus, KeyRound, Trash2, Compass, Coins } from "lucide-react-native";
import { MyCurrenciesEditor } from "./CurrencyPicker";
import { saveMyCurrencies, useMyCurrencies } from "./currencyPrefs";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { Txt, useUI } from "./ui";
import { api, API_URL, request } from "./api";
import { shadow, pageStyle } from "./kit";
import { BigButton } from "./HomeDash";
import { PalettePicker } from "./PalettePicker";
import { LanguagePicker } from "./LanguagePicker";
import { appearanceLabels, type PaletteId, type ThemeMode } from "./palettes";
import { wt } from "./webStrings";
import { useTourRef, useTourScroll } from "./Tour";
import type { Session } from "./storage";

const photoCopy = {
  hr: { title: "Profilna slika", upload: "Učitaj sliku", camera: "Slikaj", remove: "Ukloni sliku", hint: "Vide je ostali članovi tvojih grupa. Bez slike vidi se početno slovo." },
  en: { title: "Profile picture", upload: "Upload picture", camera: "Take photo", remove: "Remove picture", hint: "Shown instead of your initial. Square crop, small size." },
};
/** Kvadratni izrez (sustavski alat za obrezivanje) pa mala JPEG slika (do ~68 000 znakova, kao i do sada). */
async function pickSquare(camera: boolean) {
  if (camera) { const perm = await ImagePicker.requestCameraPermissionsAsync(); if (!perm.granted) throw new Error("Dopusti kameru u postavkama uređaja. / Allow camera access."); }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 1 };
  const result = camera ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;
  const asset = result.assets[0];
  for (const compress of [0.8, 0.6, 0.45, 0.3]) {
    const out = await ImageManipulator.manipulateAsync(asset.uri, [{ resize: { width: 256, height: 256 } }], { compress, format: ImageManipulator.SaveFormat.JPEG, base64: true });
    if (!out.base64) continue;
    const url = `data:image/jpeg;base64,${out.base64}`;
    if (url.length <= 68000) return url;
  }
  throw new Error("Slika je prevelika. / Image is too large.");
}

/** Postavke kao na webu: Moj račun (slika, odjava), Lozinka, Izgled i jezik, Vodič, Pretplate. */
export function SettingsScreen({ session, avatar, setAvatar, locale, themeMode, paletteId, preferences, run, onLogin, onRegister, onSignOut, onPlans, onTour }: {
  session: Session | null; avatar: string | null; setAvatar: (a: string | null) => void;
  locale: "hr" | "en" | "de" | "ja"; themeMode: ThemeMode; paletteId: PaletteId;
  preferences: (language: "hr" | "en" | "de" | "ja", mode?: ThemeMode, palette?: PaletteId) => void;
  run: (f: () => Promise<void>) => Promise<boolean>; onLogin: () => void; onRegister: () => void; onSignOut: () => void; onPlans: () => void; onTour?: () => void;
}) {
  const { c, t, busy } = useUI();
  const width = useWindowDimensions().width;
  const pc = locale === "hr" ? photoCopy.hr : photoCopy.en;
  const labels = appearanceLabels[locale] ?? appearanceLabels.en;
  const [menu, setMenu] = useState(false);
  const [google, setGoogle] = useState(false);
  useEffect(() => { if (!session) return; let live = true; request<{ user: { googleAccount?: boolean } }>("/auth/me").then((r) => { if (live) setGoogle(!!r.user.googleAccount); }).catch(() => {}); return () => { live = false; }; }, [session?.user.id]);
  const changeImage = (camera: boolean | null) => void run(async () => {
    setMenu(false);
    const image = camera === null ? null : await pickSquare(camera);
    if (camera !== null && !image) return;
    await api.setProfileImage(image); setAvatar(image);
  });
  const [pwOpen, setPwOpen] = useState(false), [pw, setPw] = useState({ currentPassword: "", newPassword: "", repeatPassword: "" }), [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const savePw = () => {
    setPwMsg(null);
    if (pw.newPassword.length < 8) { setPwMsg({ ok: false, text: wt(t, "passwordTooShort") }); return; }
    if (pw.newPassword !== pw.repeatPassword) { setPwMsg({ ok: false, text: wt(t, "invalidPasswordMatch") }); return; }
    void (async () => {
      try { await request<{ ok: boolean }>("/auth/me/password", "POST", pw); setPw({ currentPassword: "", newPassword: "", repeatPassword: "" }); setPwOpen(false); setPwMsg({ ok: true, text: wt(t, "pwSaved") }); }
      catch (e) { setPwMsg({ ok: false, text: e instanceof Error ? e.message : String(e) }); }
    })();
  };
  const myCur = useMyCurrencies(), [curOpen, setCurOpen] = useState(false);
  const tourRef = useTourRef(), tourScroll = useTourScroll("settings");
  const card = [shadow, { backgroundColor: c.card, borderRadius: 24, paddingVertical: 22, paddingHorizontal: 24, gap: 14 }];
  const label = (s: string) => <Text style={{ fontSize: 12, fontWeight: "800", letterSpacing: 1, color: c.muted, marginTop: 16, marginHorizontal: 6, textTransform: "uppercase" }}>{s}</Text>;
  const pwInput = (key: keyof typeof pw, l: string) => (
    <View style={{ gap: 6 }} key={key}>
      <Txt bold size={13}>{l}</Txt>
      <TextInput secureTextEntry maxLength={80} value={pw[key]} onChangeText={(v) => setPw({ ...pw, [key]: v })} autoCapitalize="none" accessibilityLabel={l}
        style={{ height: 48, borderRadius: 16, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, fontSize: 16, color: c.ink, backgroundColor: c.bg }} />
    </View>
  );
  // Kao web (flex-wrap): kad ima mjesta, gumbi stoje u retku desno od naslova / jedan do drugoga.
  const inner = (width >= 1024 ? 600 : Math.min(width - 40, 640)) - 48;
  const rowWide = inner >= 430, btnRow = inner >= 330;
  const rowHead = (Icon: typeof KeyRound, title: string, hint: string, right?: React.ReactNode) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.tint, alignItems: "center", justifyContent: "center" }}><Icon size={20} color={c.accent} /></View>
      <View style={{ flex: 1 }}><Txt bold size={17} style={{ fontWeight: "800" }}>{title}</Txt><Txt muted size={12}>{hint}</Txt></View>
      {right}
    </View>
  );
  const smallBtn = (l: string, onPress: () => void, filled = false, danger = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={l} disabled={busy} onPress={onPress}
      style={({ pressed }) => ({ height: 44, paddingHorizontal: 18, borderRadius: 22, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 8, backgroundColor: filled ? c.accent : c.card, borderWidth: filled ? 0 : 2, borderColor: c.line, opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ fontSize: 14, fontWeight: "800", color: filled ? c.onAccent : danger ? c.debt : c.accent }}>{l}</Text>
    </Pressable>
  );
  return (
    <ScrollView ref={tourScroll.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={pageStyle(width, "settings")}>
      <View ref={tourScroll.content} collapsable={false} style={{ gap: 12 }}>
      <Txt bold size={30} style={{ fontWeight: "800", letterSpacing: -0.9, lineHeight: 39 }}>{wt(t, "settingsNav")}</Txt>
      {label(wt(t, "myAccount"))}
      {session ? (
        <View ref={tourRef("settings.account")} collapsable={false} style={card}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.tint, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
              {avatar ? <Image source={{ uri: avatar }} style={{ width: 72, height: 72 }} /> : <Txt bold size={28}>{(session.user.username || "?").slice(0, 1).toUpperCase()}</Txt>}
            </View>
            <View style={{ flex: 1 }}><Txt bold size={20}>{session.user.username}</Txt><Txt muted size={12}>{pc.hint}</Txt></View>
          </View>
          <View style={btnRow ? { flexDirection: "row", gap: 10, alignItems: "flex-start" } : { gap: 10 }}>
            <View style={btnRow ? { flex: 1, gap: 10 } : { gap: 10 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: menu }} disabled={busy} onPress={() => setMenu((v) => !v)}
              style={({ pressed }) => ({ height: 44, borderRadius: 28, backgroundColor: c.accent, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: pressed ? 0.85 : 1 })}>
              <Camera size={18} color={c.onAccent} /><Text style={{ color: c.onAccent, fontWeight: "800", fontSize: 14 }}>{pc.title}</Text>
              <View style={{ transform: [{ rotate: menu ? "180deg" : "0deg" }] }}><ChevronDown size={18} color={c.onAccent} /></View>
            </Pressable>
            {menu && (
              <View accessibilityRole="menu" style={[shadow, { backgroundColor: c.card, borderRadius: 18, padding: 6, borderWidth: 1, borderColor: c.line }]}>
                {([[ImagePlus, pc.upload, () => changeImage(false)], ...(Platform.OS !== "web" ? [[Camera, pc.camera, () => changeImage(true)]] : []), ...(avatar ? [[Trash2, pc.remove, () => changeImage(null), true]] : [])] as [typeof Camera, string, () => void, boolean?][]).map(([Icon, l, fn, danger]) => (
                  <Pressable key={l} accessibilityRole="menuitem" onPress={fn} style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 12, borderRadius: 12, backgroundColor: pressed ? c.tint : "transparent" })}>
                    <Icon size={18} color={danger ? c.debt : c.accent} /><Text style={{ fontSize: 15, fontWeight: "700", color: danger ? c.debt : c.ink }}>{l}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            </View>
            <View style={btnRow ? { flex: 1 } : undefined}>{smallBtn(wt(t, "signOut"), onSignOut, false, true)}</View>
          </View>
        </View>
      ) : (
        <View ref={tourRef("settings.account")} collapsable={false} style={card}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: c.tint, alignItems: "center", justifyContent: "center" }}><Txt bold size={22}>?</Txt></View>
            <View style={{ flex: 1 }}><Txt bold size={18}>{wt(t, "settingsGuestTitle")}</Txt><Txt muted size={12}>{wt(t, "settingsGuestHint")}</Txt></View>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}>{smallBtn(wt(t, "login"), onLogin, true)}</View>
            <View style={{ flex: 1 }}>{smallBtn(wt(t, "welcomeCreateAccount"), onRegister)}</View>
          </View>
        </View>
      )}
      {session && (
        <View ref={tourRef("settings.password")} collapsable={false} style={card}>
          {rowHead(KeyRound, wt(t, "pwTitle"), google ? wt(t, "pwHintGoogle") : wt(t, "pwHint"), !pwOpen && rowWide ? smallBtn(wt(t, "pwChange"), () => { setPwOpen(true); setPwMsg(null); }) : undefined)}
          {!pwOpen && !rowWide && <View style={{ alignSelf: "flex-start" }}>{smallBtn(wt(t, "pwChange"), () => { setPwOpen(true); setPwMsg(null); })}</View>}
          {pwOpen && <>
            {pwInput("currentPassword", google ? wt(t, "pwCurrentOptional") : wt(t, "pwCurrent"))}
            {pwInput("newPassword", wt(t, "pwNew"))}
            {pwInput("repeatPassword", wt(t, "pwRepeat"))}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <View style={{ flex: 1 }}><BigButton outline label={wt(t, "cancel")} onPress={() => { setPwOpen(false); setPwMsg(null); }} /></View>
              <View style={{ flex: 1 }}><BigButton label={wt(t, "pwSave")} disabled={(!google && !pw.currentPassword) || !pw.newPassword} onPress={savePw} /></View>
            </View>
          </>}
          {pwMsg && <Txt bold size={13} style={{ color: pwMsg.ok ? c.success : c.debt }}>{pwMsg.text}</Txt>}
        </View>
      )}
      {label(wt(t, "settingsLook"))}
      <View ref={tourRef("settings.look")} collapsable={false} style={card}>
        <Txt bold size={16} style={{ fontWeight: "800" }}>{wt(t, "language")}</Txt>
        <LanguagePicker selected={locale} onChange={(code) => preferences(code, themeMode)} />
        <View style={{ height: 1, backgroundColor: c.line, marginVertical: 4 }} />
        <Txt bold size={16} style={{ fontWeight: "800" }}>{labels.palette}</Txt>
        <PalettePicker selected={paletteId} onChange={(id) => preferences(locale, themeMode, id)} />
        <Txt bold size={16} style={{ fontWeight: "800", marginTop: 10 }}>{labels.mode}</Txt>
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: 4, backgroundColor: c.bg, borderRadius: 22, padding: 4 }}>
          {(["system", "light", "dark"] as ThemeMode[]).map((m) => (
            <Pressable key={m} accessibilityRole="radio" aria-checked={themeMode === m} accessibilityState={{ checked: themeMode === m }} onPress={() => preferences(locale, m)}
              style={{ flex: 1, height: 44, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: themeMode === m ? c.accent : "transparent" }}>
              <Text style={{ fontSize: 15, fontWeight: "700", color: themeMode === m ? c.onAccent : c.muted }}>{labels[m]}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <View ref={tourRef("settings.currencies")} collapsable={false} style={card}>
        {rowHead(Coins, wt(t, "myCurrencies"), myCur.length ? myCur.join(" · ") : wt(t, "myCurrenciesNone"), rowWide ? smallBtn(wt(t, "editCurrencies"), () => setCurOpen(true)) : undefined)}
        {!rowWide && <View style={{ alignSelf: "flex-start" }}>{smallBtn(wt(t, "editCurrencies"), () => setCurOpen(true))}</View>}
      </View>
      <MyCurrenciesEditor visible={curOpen} initial={myCur} onSave={saveMyCurrencies} onClose={() => setCurOpen(false)} />
      {onTour && (
        <View ref={tourRef("settings.tour")} collapsable={false} style={card}>
          {rowHead(Compass, wt(t, "tourTitle"), wt(t, "tourHint"), rowWide ? smallBtn(wt(t, "tourReplay"), onTour) : undefined)}
          {!rowWide && <View style={{ alignSelf: "flex-start" }}>{smallBtn(wt(t, "tourReplay"), onTour)}</View>}
        </View>
      )}
      {label(wt(t, "subscriptions"))}
      <Pressable ref={tourRef("settings.plans")} collapsable={false} accessibilityRole="link" onPress={onPlans} style={({ pressed }) => [...card, { flexDirection: "row", alignItems: "center", opacity: pressed ? 0.85 : 1 }]}>
        <View style={{ flex: 1 }}><Txt bold>{wt(t, "subscriptions")}</Txt><Txt muted size={12}>{wt(t, "settingsPlansHint")}</Txt></View>
        <Txt bold size={20} style={{ color: c.accent, fontWeight: "800" }}>{"\u203A"}</Txt>
      </Pressable>
      <Txt muted size={12} style={{ textAlign: "center", marginTop: 8 }}>{t("Verzija", "Version")} · 1.0.0{!API_URL ? " · " + t("API još nije konfiguriran.", "API is not configured yet.") : ""}</Txt>
    </View>
    </ScrollView>
  );
}
