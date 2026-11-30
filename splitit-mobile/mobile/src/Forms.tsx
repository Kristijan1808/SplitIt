import React, { useState, useEffect } from "react";
import { Pressable, View, Platform, useWindowDimensions } from "react-native";
import { ScrollView } from "./keyboard";
import { TextInput, Text as RNText } from "./font";
import { BackButton } from "./kit";
import { ArrowLeft, Trash2, Plus, UserPlus } from "lucide-react-native";
import { pageStyle, shadow } from "./kit";
import { BigButton } from "./HomeDash";
import { api } from "./api";
import { Button, Card, Chip, Field, Heading, Page, Txt, useUI, s } from "./ui";
import type { Group } from "./types";
import type { Run } from "./GroupScreen";
export function GroupForm({
  create,
  run,
  open,
  initialCode = "",signedIn=false,onBack,
}: {
  initialCode?: string;signedIn?:boolean;onBack?:()=>void;
  create: boolean;
  run: Run;
  open: (g: Group) => Promise<void>;
}) {
  const { t,c } = useUI();const [tried,setTried]=useState(false);
  const width = useWindowDimensions().width;
  const [access,setAccess]=useState<"ANONYMOUS_ONLY"|"MIXED"|"REGISTERED_ONLY">("ANONYMOUS_ONLY");
  const [name, setName] = useState(initialCode);
  const [password, setPassword] = useState("");
  const [people, setPeople] = useState<string[]>([""]);
  useEffect(() => {
    if (!create) {
      setName(initialCode);
      setPassword("");
    }
  }, [initialCode, create]);
  const [created, setCreated] = useState<Group | null>(null);
  const names=people.map(n=>n.trim().toLowerCase());
  const badName=create?name.trim().length<3:!(/^[A-Z0-9]{6}$/i.test(name.trim()));
  const badPass=create?password.trim().length<4:!password;
  const badPerson=(i:number)=>!names[i]||names.indexOf(names[i])!==i;
  async function submit() {
    setTried(true);if(!created&&(badName||badPass||(create&&access!=="REGISTERED_ONLY"&&names.some((_,i)=>badPerson(i)))))return;
    await run(async () => {
      if (created) {
        await open(created);
        return;
      }
      if (create) {
        const list = [...new Set(people.map((x) => x.trim()).filter(Boolean))];
        const result = await api.create({
          name: name.trim(),
          password,
          people: access==="REGISTERED_ONLY"?[]:list,
          accessType:access,
        });
        setCreated(result);
        await open(result);
      } else {
        await open(
          await api.join({
            code: name.trim().toUpperCase(),
            password,
          }),
        );
      }
    });
  }
  const field = (label: string, value: string, onChange: (v: string) => void, opts: { secure?: boolean; max?: number; placeholder?: string; error?: string | false; caps?: boolean } = {}) => (
    <View style={{ gap: 4 }}>
      <View style={[shadow, { backgroundColor: c.card, borderRadius: 16, paddingTop: 10, paddingHorizontal: 14, paddingBottom: 4, borderWidth: opts.error ? 2 : 0, borderColor: c.debt }]}>
        <Txt bold size={11}>{label}</Txt>
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} secureTextEntry={opts.secure} maxLength={opts.max ?? 80} autoCapitalize={opts.caps ? "characters" : "none"} autoCorrect={false}
          placeholder={opts.placeholder} placeholderTextColor={c.muted} style={{ height: 38, fontSize: 17, fontWeight: value ? "800" : "400", color: c.ink, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}) }} />
      </View>
      {!!opts.error && <Txt size={13} style={{ color: c.debt, marginLeft: 6 }}>{opts.error}</Txt>}
    </View>
  );
  const label = (l: string) => <RNText style={{ fontSize: 12, fontWeight: "800", letterSpacing: 1, color: c.muted, marginTop: 8, marginHorizontal: 4, textTransform: "uppercase" }}>{l}</RNText>;
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[pageStyle(width, create ? "default" : "narrow"), { gap: 12 }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        {onBack ? <BackButton chevron onPress={onBack} /> : <View style={{ width: 44 }} />}
        <RNText style={{ flex: 1, textAlign: "center", fontSize: 17, fontWeight: "800", color: c.ink }}>{create ? t("Kreiraj grupu", "Create group") : t("Pridruži se grupi", "Join a group")}</RNText>
        <View style={{ width: 44 }} />
      </View>
      {!create && <Txt muted size={12}>{t("Unesite 6-znamenkasti kod grupe i zajedničku lozinku.", "Enter the 6-character group code and the shared password.")}</Txt>}
      {field(create ? t("Naziv grupe", "Group name") : t("Kod grupe", "Group code"), name, (value) => setName(create ? value : value.toUpperCase()), { max: create ? 80 : 6, caps: !create, placeholder: create ? t("npr. Vikend u Splitu", "e.g. Weekend in Split") : "AB12CD",
        error: tried && badName && (create ? t("Naziv treba imati najmanje 3 znaka.", "Use at least 3 characters.") : t("Unesi kod od 6 slova ili brojeva.", "Enter the 6-character code.")) })}
      {field(t("Lozinka", "Password"), password, setPassword, { secure: true, placeholder: create ? t("Najmanje 4 znaka", "At least 4 characters") : undefined,
        error: tried && badPass && (create ? t("Lozinka treba imati najmanje 4 znaka.", "Use at least 4 characters.") : t("Unesi lozinku.", "Enter the password.")) })}
      {create && <>
        {label(t("Pristup grupi", "Group access"))}
        {([
          ["ANONYMOUS_ONLY", t("Samo anonimni", "Anonymous only"), t("Pristup uz kod i lozinku, bez računa.", "Join with code and password, no account needed.")],
          ["REGISTERED_ONLY", t("Samo registrirani korisnici", "Registered users only"), signedIn ? t("Članovi trebaju račun i prijavu.", "Members need an account and to sign in.") : t("Prvo se prijavi u Postavkama, pa izradi ovu grupu.", "Sign in under Settings before creating this group.")],
          ["MIXED", t("Kombinirani pristup", "Mixed access"), t("Članovi s računom ili uz kod i lozinku.", "Members can sign in or join with the group code and password.")],
        ] as const).map(([id, l, hint]) => {
          const on = access === id, off = id === "REGISTERED_ONLY" && !signedIn;
          return (
            <Pressable key={id} accessibilityRole="radio" accessibilityLabel={l} aria-checked={on} accessibilityState={{ checked: on, disabled: off }} disabled={off} onPress={() => setAccess(id)}
              style={{ minHeight: 74, paddingVertical: 14, paddingHorizontal: 16, borderRadius: 18, borderWidth: 2, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.tint : c.card, opacity: off ? 0.55 : 1, gap: 4, justifyContent: "center" }}>
              <Txt bold size={16} style={{ fontWeight: "800" }}>{l}</Txt><Txt muted size={13}>{hint}</Txt>
            </Pressable>
          );
        })}
      </>}
      {create && access !== "REGISTERED_ONLY" && <>
        {label(t("Sudionici", "Participants"))}
        {people.map((value, index) => (
          <View key={index} style={{ gap: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TextInput accessibilityLabel={`${t("Sudionik", "Participant")} ${index + 1}`} value={value} maxLength={60} placeholder={t("Unesite ime sudionika", "Enter participant name")} placeholderTextColor={c.muted}
                onChangeText={(v) => setPeople((xs) => xs.map((x, i) => (i === index ? v : x)))}
                style={[shadow, { flex: 1, height: 48, borderRadius: 16, backgroundColor: c.card, paddingHorizontal: 14, fontSize: 16, color: c.ink, borderWidth: tried && badPerson(index) ? 2 : 0, borderColor: c.debt, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}) }]} />
              {people.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel={`${t("Ukloni", "Remove")} ${index + 1}`} onPress={() => setPeople((xs) => xs.filter((_, i) => i !== index))}
                style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.bg, alignItems: "center", justifyContent: "center" }}><Trash2 size={17} color={c.muted} /></Pressable>}
            </View>
            {tried && badPerson(index) && <Txt size={12} style={{ color: c.debt, marginLeft: 6 }}>{t("Unesi različito ime za svakog sudionika.", "Enter a distinct name for each participant.")}</Txt>}
          </View>
        ))}
        <Pressable accessibilityRole="button" onPress={() => setPeople((xs) => [...xs, ""])} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, alignSelf: "flex-start" }}>
          <Plus size={18} color={c.accent} /><RNText style={{ color: c.accent, fontWeight: "800", fontSize: 15 }}>{t("Dodaj sudionika", "Add participant")}</RNText>
        </Pressable>
      </>}
      <BigButton icon={!create ? <UserPlus size={18} color={c.onAccent} /> : undefined}
        label={created ? t("Otvori izrađenu grupu", "Open created group") : create ? t("Napravi novu grupu", "Create new group") : t("Pridruži se grupi", "Join group")} onPress={() => void submit()} />
    </ScrollView>
  );
}
