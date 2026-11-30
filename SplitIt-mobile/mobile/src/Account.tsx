import { Pressable, useWindowDimensions } from "react-native";
import { ScrollView } from "./keyboard";
import { TextInput, Text as RNText } from "./font";
import { BackButton } from "./kit";
import { ArrowLeft } from "lucide-react-native";
import { pageStyle, shadow } from "./kit";
import { BigButton } from "./HomeDash";
import React, { useEffect, useRef, useState } from "react";
import { Platform, Linking, View } from "react-native";
import { api, request, WEB_URL } from "./api";
import { AvatarImage, pickAvatarDataUrl } from "./AvatarImage";
import type { Session } from "./storage";
import { Button, Card, Chip, Heading, Page, Field, Txt, useUI, s } from "./ui";
import type { Run } from "./GroupScreen";
function Google({ accept }: { accept: (credential: string) => void }) {
  const ref = useRef<any>(null),
    handler = useRef(accept);
  handler.current = accept;
  const { t } = useUI();
  const [failed, fail] = useState(false);
  const id = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
  useEffect(() => {
    if (!id) return;
    const render = () => {
      const g = (window as any).google;
      if (!ref.current || !g) return;
      ref.current.replaceChildren();
      g.accounts.id.initialize({
        client_id: id,
        callback: (x: any) => handler.current(x.credential),
      });
      g.accounts.id.renderButton(ref.current, {
        theme: "outline",
        size: "large",
        width: 260,
      });
    };
    if ((window as any).google) {
      render();
      return;
    }
    let script = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]',
    );
    if (!script) {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      document.head.append(script);
    }
    const error = () => fail(true);
    script.addEventListener("load", render);
    script.addEventListener("error", error);
    return () => {
      script?.removeEventListener("load", render);
      script?.removeEventListener("error", error);
    };
  }, [id]);
  return !id || failed ? (
    <Txt muted>
      {t(
        "Google prijava trenutačno nije dostupna.",
        "Google sign-in unavailable.",
      )}
    </Txt>
  ) : (
    <View ref={ref} />
  );
}
export function Account({
  session,
  change,
  run,
  onSkip,
  startRegister,
  onBack,
}: {
  onBack?: () => void;
  onSkip?: () => void;
  startRegister?: boolean;
  session: Session | null;
  change: (s: Session | null) => Promise<void>;
  run: Run;
}) {
  const width = useWindowDimensions().width;
  const { t, c } = useUI(),
    [register, setRegister] = useState(!!startRegister),
    [name, N] = useState(""),
    [password, P] = useState(""),
    [repeat, R] = useState(""),
    [email, M] = useState(""),
    [tried, T] = useState(false),
    [approved, A] = useState(false);
  const [avatar, setAvatar] = useState<string | null>(null);
  useEffect(() => {
    if (!session) { setAvatar(null); return; }
    let active = true;
    api.me().then((r) => { if (active) setAvatar(r.user.avatarImage ?? null); }).catch(() => {});
    return () => { active = false; };
  }, [session?.token]);
  const changeAvatar = (image: string | null) =>
    run(async () => { await api.setProfileImage(image); setAvatar(image); });
  const [ticket, K] = useState<{
      id: string;
      pickup: string;
      approval: string;
    } | null>(null),
    [pollError, E] = useState("");
  const incoming =
    Platform.OS === "web"
      ? new URLSearchParams(window.location.hash.slice(1))
      : null;
  useEffect(() => {
    if (!ticket) return;
    let active = true,
      busy = false;
    const until = Date.now() + 300000;
    const timer = setInterval(async () => {
      if (!active || busy) return;
      busy = true;
      try {
        if (Date.now() > until)
          throw Error(t("Prijava je istekla.", "Sign-in expired."));
        const r = await request<{ session?: Session }>(
          "/auth/device/take",
          "POST",
          { id: ticket.id, pickup: ticket.pickup },
        );
        if (active && r.session) {
          K(null);
          await change(r.session);
        }
      } catch (e) {
        if (active) {
          E(String(e));
          K(null);
        }
      } finally {
        busy = false;
      }
    }, 2500);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [ticket]);
  const badName = register
      ? !/^[a-zA-Z0-9_.-]{4,32}$/.test(name.trim())
      : name.trim().length < 4,
    badPass = password.length < 8 || password.length > 80,
    badEmail = register && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const submit = () => {
    T(true);
    if (badName || badPass || badEmail || (register && repeat !== password)) return;
    void run(async () =>
      change(
        await request<Session>(
          register ? "/auth/register" : "/auth/login",
          "POST",
          {
            username: name.trim(),
            password,
            ...(register ? { repeatPassword: repeat, email: email.trim().toLowerCase() } : {}),
          },
        ),
      ),
    );
  };
  const field = (label: string, value: string, onChange: (v: string) => void, opts: { secure?: boolean; max?: number; placeholder?: string; error?: string | false } = {}) => (
    <View style={{ gap: 4 }}>
      <View style={[shadow, { backgroundColor: c.card, borderRadius: 16, paddingTop: 10, paddingHorizontal: 14, paddingBottom: 4, borderWidth: opts.error ? 2 : 0, borderColor: c.debt }]}>
        <Txt bold size={11} style={{ color: c.ink }}>{label}</Txt>
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} secureTextEntry={opts.secure} maxLength={opts.max ?? 120} autoCapitalize="none" autoCorrect={false}
          placeholder={opts.placeholder} placeholderTextColor={c.muted} style={{ height: 36, fontSize: 16, color: c.ink, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}) }} />
      </View>
      {!!opts.error && <Txt size={13} style={{ color: c.debt, marginLeft: 6 }}>{opts.error}</Txt>}
    </View>
  );
  const tabBtn = (on: boolean, label: string, onPress: () => void) => (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={onPress} style={{ height: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: "center", backgroundColor: on ? c.accent : c.card }}>
      <RNText style={{ fontSize: 14, fontWeight: "700", color: on ? c.onAccent : c.muted }}>{label}</RNText>
    </Pressable>
  );
  const split = !session && width >= 1024;
  const form = (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={split ? { flexGrow: 1, justifyContent: "center", padding: 40, gap: 12, width: "100%", maxWidth: 500, alignSelf: "center" } : [pageStyle(width, "narrow"), { gap: 12 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {onBack ? <BackButton chevron onPress={onBack} /> : <View style={{ width: 44 }} />}
        <RNText style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: "800", color: c.ink }}>{t("Moj račun", "My account")}</RNText>
        <View style={{ width: 44 }} />
      </View>
      {session ? (
        <View style={[shadow, { backgroundColor: c.card, borderRadius: 24, padding: 22, gap: 12 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
            {avatar ? <AvatarImage uri={avatar} size={72} /> : <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: c.tint, alignItems: "center", justifyContent: "center" }}><Txt bold size={28}>{(session.user.username || "?").slice(0, 1).toUpperCase()}</Txt></View>}
            <Txt bold size={20} style={{ flex: 1 }}>{session.user.username || t("Prijavljen/a", "Signed in")}</Txt>
          </View>
          {incoming?.get("id") && incoming.get("approval") && !approved && (
            <BigButton label={t("Potvrdi prijavu na mobitelu", "Approve mobile sign-in")} onPress={() => void run(async () => {
              await request("/auth/device/approve", "POST", { id: incoming.get("id"), approval: incoming.get("approval") });
              A(true); window.history.replaceState(null, "", "/login");
            })} />
          )}
          {approved && <Txt>{t("Prijava je potvrđena. Vrati se u aplikaciju.", "Approved. Return to the app.")}</Txt>}
          <BigButton outline danger label={t("Odjava", "Sign out")} onPress={() => void run(() => change(null))} />
        </View>
      ) : (<>
        <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 8 }}>
          {tabBtn(!register, t("Prijava", "Sign in"), () => { setRegister(false); T(false); })}
          {tabBtn(register, t("Registracija", "Register"), () => { setRegister(true); T(false); })}
        </View>
        {field(register ? t("Korisničko ime", "Username") : t("Korisničko ime ili e-pošta", "Username or email"), name, N, { max: register ? 32 : 254, placeholder: register ? t("Unesite korisničko ime", "Enter a username") : t("Unesite ime ili email", "Enter username or email"), error: tried && badName && t("Provjeri korisničko ime.", "Check your username.") })}
        {register && field(t("E-pošta", "Email"), email, M, { max: 254, placeholder: "ime@primjer.hr", error: tried && badEmail && t("Upiši ispravnu adresu e-pošte.", "Enter a valid email address.") })}
        {field(t("Lozinka", "Password"), password, P, { secure: true, max: 80, placeholder: t("Unesite lozinku", "Enter your password"), error: tried && badPass && t("Lozinka treba imati 8–80 znakova.", "Use 8–80 characters.") })}
        {register && field(t("Ponovi lozinku", "Repeat password"), repeat, R, { secure: true, max: 80, error: tried && repeat !== password && t("Lozinke se ne podudaraju.", "Passwords do not match.") })}
        <BigButton label={register ? t("Izradi račun", "Create account") : t("Prijava", "Sign in")} onPress={submit} />
        <Txt muted size={13} style={{ textAlign: "center" }}>{t("ili", "or")}</Txt>
        {Platform.OS === "web" ? (
          <Google accept={(credential) => void run(async () => change(await request<Session>("/auth/google", "POST", { credential })))} />
        ) : (
          <BigButton outline disabled={!!ticket} label={t("Nastavi s Googleom", "Continue with Google")} onPress={() => void run(async () => {
            if (!WEB_URL) throw Error("Postavi EXPO_PUBLIC_WEB_URL.");
            const x = await request<NonNullable<typeof ticket>>("/auth/device/start", "POST");
            await Linking.openURL(WEB_URL + "/login#id=" + x.id + "&approval=" + x.approval);
            E(""); K(x);
          })} />
        )}
        {ticket && (<>
          <Txt>{t("Potvrdi prijavu u pregledniku pa se vrati ovdje.", "Approve sign-in in your browser, then return here.")}</Txt>
          <BigButton outline label={t("Otkaži", "Cancel")} onPress={() => K(null)} />
        </>)}
        {!!pollError && <Txt style={{ color: c.danger }}>{pollError}</Txt>}
        {onSkip && <BigButton outline label={t("Nastavi bez računa", "Continue without an account")} onPress={onSkip} />}
      </>)}
    </ScrollView>
  );
  return (
    split ? (
      // Desktop bez prijave (kao web .zLoginPage): lijevo zelena polovica s porukom, desno obrazac.
      <View style={{ flex: 1, flexDirection: "row" }}>
        {/* omjer 5 : 7 kao web (grid 5fr 7fr): razmak je unutra da ne mijenja širinu stupca */}
        <View style={{ flex: 5, flexBasis: 0, minWidth: 0, backgroundColor: c.hero }}>
          <View style={{ flex: 1, padding: 64, justifyContent: "flex-end" }}>
            <View style={{ width: 58, height: 58, borderRadius: 16, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }}><RNText style={{ fontSize: 28, fontWeight: "800", color: c.accent }}>÷</RNText></View>
            <RNText style={{ fontSize: 46, lineHeight: 48, letterSpacing: -1.8, fontWeight: "800", color: "#fff", marginTop: 32 }}>{t("Dobra ekipa\ndijeli fer.", "Good company\nshares fairly.")}</RNText>
          </View>
        </View>
        <View style={{ flex: 7, flexBasis: 0, minWidth: 0 }}>{form}</View>
      </View>
    ) : form
  );
}
export { Plans } from "./Plans";
