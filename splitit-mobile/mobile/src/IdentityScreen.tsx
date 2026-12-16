import React, { useState } from "react";
import { View, Pressable, Platform } from "react-native";
import { ScrollView } from "./keyboard";
import { TextInput } from "./font";
import { Plus, X } from "lucide-react-native";
import { Txt, useUI } from "./ui";
import { api } from "./api";
import { GroupTile, shadow } from "./kit";
import { BigButton } from "./HomeDash";
import type { Group, Workflow } from "./types";
import type { Run } from "./GroupScreen";

/**
 * "Tko ste vi?" — isti izgled kao prozor na webu: kartica iznad zatamnjenog zaglavlja grupe,
 * popis imena (dodir = odabir), zauzeta imena prigušena, i "Nema me na popisu · novo ime".
 */
export function IdentityScreen({ group, workflow, run, done, leave, guest }: { group: Group; workflow: Workflow; run: Run; done: (id: string) => Promise<void>; leave: () => void; guest: boolean }) {
  const { c, t, busy } = useUI();
  const [adding, setAdding] = useState(false), [name, setName] = useState("");
  const people = workflow.people.filter((p) => !p.inactive);
  const blocked = group.locked || workflow.archived;
  const duplicate = !!name.trim() && people.some((p) => p.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase());
  const choose = (id: string) => void run(async () => { await api.claim(group.slug, id); await done(id); });
  const addMe = () => void run(async () => { const r = await api.createIdentity(group.slug, name.trim()); await done(r.personId); });
  return (
    <View style={{ flex: 1 }}>
      {/* Zaglavlje grupe iza prozora, kao na webu */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 16, paddingHorizontal: 20, opacity: 0.35 }}>
        <View style={[shadow, { width: 44, height: 44, borderRadius: 22, backgroundColor: c.card }]} />
        <GroupTile avatar={workflow.avatar} name={group.name} size={48} radius={15} />
        <View style={{ flex: 1 }}>
          <Txt bold size={22} numberOfLines={1}>{group.name}</Txt>
          <Txt muted size={13}>{people.length} {people.length === 1 ? t("sudionik", "member") : t("sudionika", "members")} · {group.currency || "EUR"}</Txt>
        </View>
      </View>
      <View style={{ position: "absolute", inset: 0, backgroundColor: "rgba(8,28,21,0.5)" } as object} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: "center", padding: 24 }}>
        <View accessibilityRole="none" style={{ width: "100%", maxWidth: 460, alignSelf: "center", backgroundColor: c.card, borderRadius: 22, padding: 16, gap: 12, shadowColor: "#0F3D2E", shadowOpacity: 0.18, shadowRadius: 50, shadowOffset: { width: 0, height: 22 }, elevation: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <Txt bold size={18}>{t("Tko ste vi?", "Who are you?")}</Txt>
            <Pressable accessibilityRole="button" accessibilityLabel={t("Natrag na moje grupe", "Back to my groups")} disabled={busy} onPress={leave} hitSlop={6}
              style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 12, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}>
              <X size={16} color={c.accent} />
            </Pressable>
          </View>
          <Txt muted>{t("Odaberite svog sudionika u grupi.", "Choose the participant you are in this group.")}</Txt>
          {blocked && <Txt style={{ color: c.debt }}>{t("Grupa je zaključana ili arhivirana. Administrator je treba otvoriti prije odabira imena.", "The group is locked or archived. An administrator must reopen it before you can choose a name.")}</Txt>}
          {!people.length && <Txt muted>{t("Još nema sudionika. Upiši svoje ime ispod.", "No participants yet. Enter your name below.")}</Txt>}
          <View style={{ gap: 8 }}>
            {people.map((p) => {
              const taken = !!(p.accountLinked || (!guest && p.claimed)) && !p.mine;
              const off = busy || blocked || taken;
              return (
                <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={`${p.name}${taken ? t(" · ime je zauzeto", " · name is taken") : ""}`} accessibilityState={{ disabled: off }} disabled={off} onPress={() => choose(p.id)}
                  style={({ pressed }) => ({ minHeight: 48, justifyContent: "center", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 16, borderWidth: 1, borderColor: c.line, backgroundColor: c.tint, opacity: taken ? 0.5 : pressed ? 0.75 : 1 })}>
                  <Txt bold style={{ color: c.accent }}>{p.name}</Txt>
                  {taken && <Txt muted size={12}>{p.accountLinked ? t("Povezano s računom", "Linked to an account") : t("Već povezano s drugim uređajem", "Already linked to another device")}</Txt>}
                </Pressable>
              );
            })}
          </View>
          {!blocked && (adding ? (
            <View style={{ gap: 10 }}>
              <View style={[shadow, { backgroundColor: c.card, borderRadius: 16, paddingTop: 10, paddingHorizontal: 14, paddingBottom: 4, borderWidth: duplicate ? 2 : 1, borderColor: duplicate ? c.debt : c.line }]}>
                <Txt bold size={11}>{t("Tvoje ime", "Your name")}</Txt>
                <TextInput accessibilityLabel={t("Tvoje ime", "Your name")} autoFocus value={name} onChangeText={setName} maxLength={60} onSubmitEditing={() => { if (name.trim() && !duplicate) addMe(); }}
                  style={{ height: 38, fontSize: 18, color: c.ink, ...(Platform.OS === "web" ? ({ outlineStyle: "none" } as object) : {}) }} />
              </View>
              {duplicate && <Txt size={13} style={{ color: c.debt }}>{t("Ime već postoji. Odaberi ga s popisa ako je tvoje ili upiši drugo ime.", "This name already exists. Select it if it is yours or enter another name.")}</Txt>}
              <BigButton label={t("Dodaj me i nastavi", "Add me and continue")} disabled={!name.trim() || duplicate} onPress={addMe} />
            </View>
          ) : (
            <Pressable accessibilityRole="button" onPress={() => setAdding(true)} style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40 }}>
              <Plus size={18} color={c.accent} />
              <Txt bold style={{ color: c.accent }}>{t("Nema me na popisu · novo ime", "Not listed · add a new name")}</Txt>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}
