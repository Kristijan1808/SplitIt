import React, { useEffect, useState } from "react";
import { View, Pressable, Image } from "react-native";
import { Text, TextInput } from "./font";
import { Settings2, Lock, UserCheck, Archive, ImagePlus, KeyRound, ChevronDown } from "lucide-react-native";
import { Txt, useUI } from "./ui";
import { api } from "./api";
import { ask } from "./WorkflowPanels";
import { pickAvatarDataUrl, isImageAvatar } from "./AvatarImage";
import { CurrencyPicker } from "./CurrencyPicker";
import { GROUP_ICONS, Pill, Toggle, shadow } from "./kit";
import { Av } from "./GroupParts";
import type { Group, Workflow } from "./types";

const copy = {
  hr: { currency: "Glavna valuta grupe", currencyHint: "Valutu možeš promijeniti prije prvog računa ili uplate.", icon: "Oznaka grupe", release: "Oslobodi ime", makeAdmin: "Postavi za administratora", removeAdmin: "Ukloni administratora", unarchive: "Vrati grupu iz arhive", archive: "Arhiviraj grupu", newPass: "Nova lozinka pozivnice", rotate: "Obnovi kod i lozinku", rotateAsk: "Stari kod više neće vrijediti. Nastaviti?", general: "Općenito", access: "Pristup i pozivnica", members: "Članovi s računom", archiveHead: "Arhiva", lockHint: "Zaključana grupa ne prima nove račune ni izmjene.", archiveHint: "Arhivirana grupa miče se s popisa. Svi računi i povijest ostaju sačuvani.", membersHint: "Oslobodi ime ako je član promijenio uređaj ili je odabrao pogrešno ime.", upload: "Učitaj sliku", removeImg: "Ukloni sliku", passHint: "Najmanje 8 znakova. Postojeći članovi ostaju u grupi.", owner: "Vlasnik", admin: "Administrator", member: "Član", name: "Naziv grupe", save: "Spremi promjene", lock: "Zaključaj grupu", unlock: "Otključaj grupu" },
  en: { currency: "Group currency", currencyHint: "Set before the first bill or payment.", icon: "Group icon", release: "Release name", makeAdmin: "Make admin", removeAdmin: "Remove admin", unarchive: "Unarchive group", archive: "Archive group", newPass: "New invitation password", rotate: "Replace code and password", rotateAsk: "The old code will stop working. Continue?", general: "General", access: "Access & invitation", members: "Members with an account", archiveHead: "Archive", lockHint: "A locked group accepts no new bills or edits.", archiveHint: "An archived group leaves the list. All bills and history are kept.", membersHint: "Release a name if a member switched devices or picked the wrong name.", upload: "Upload image", removeImg: "Remove image", passHint: "At least 8 characters. Existing members stay in the group.", owner: "Owner", admin: "Admin", member: "Member", name: "Group name", save: "Save changes", lock: "Lock group", unlock: "Unlock group" },
};
/** Postavke grupe kao GroupAdminTools na webu: Općenito, Pristup i pozivnica, Članovi s računom, Arhiva. */
export function GroupSettings({ group, workflow, run, refresh, locked }: { group: Group; workflow: Workflow; run: (f: () => Promise<void>) => Promise<boolean>; refresh: () => Promise<void>; locked: boolean }) {
  const { c, t, busy } = useUI();
  const k = t("hr", "en") === "hr" ? copy.hr : copy.en;
  const [name, setName] = useState(group.name), [password, setPassword] = useState(""), [curOpen, setCurOpen] = useState(false);
  useEffect(() => setName(group.name), [group.name]);
  const act = (f: () => Promise<unknown>) => void run(async () => { await f(); await refresh(); });
  const confirm = (q: string, f: () => Promise<unknown>) => ask(q, "", () => act(f));
  const card = [shadow, { backgroundColor: c.card, borderRadius: 22, padding: 18, gap: 14 }];
  const head = (Icon: typeof Lock, l: string) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Icon size={18} color={c.accent} /><Text style={{ fontSize: 12, fontWeight: "800", letterSpacing: 1, color: c.muted }}>{l.toLocaleUpperCase()}</Text></View>
  );
  const divider = <View style={{ height: 1, backgroundColor: c.line }} />;
  const input = { height: 48, borderRadius: 16, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, fontSize: 15, color: c.ink, backgroundColor: c.bg } as const;
  const saveBtn = (label: string, disabled: boolean, onPress: () => void) => (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => ({ height: 44, borderRadius: 22, backgroundColor: c.accent, alignItems: "center", justifyContent: "center", paddingHorizontal: 18, opacity: disabled ? 0.45 : pressed ? 0.85 : 1 })}>
      <Text style={{ color: c.onAccent, fontWeight: "800", fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
  const lockRow = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <View style={{ flex: 1 }}><Txt bold>{group.locked ? k.unlock : k.lock}</Txt><Txt muted size={12}>{k.lockHint}</Txt></View>
      <Toggle on={!!group.locked} label={k.lock} disabled={busy || !workflow.canAdmin} onChange={(v) => act(() => api.lock(group.slug, v))} />
    </View>
  );
  const nameForm = (
    <View style={{ gap: 8 }}>
      <Txt bold>{k.name}</Txt>
      <TextInput value={name} onChangeText={setName} maxLength={80} editable={!locked && workflow.canAdmin && !busy} accessibilityLabel={k.name} style={[input, { fontWeight: "700", fontSize: 16 }]} />
      {saveBtn(k.save, locked || !workflow.canAdmin || !name.trim() || name.trim() === group.name, () => act(() => api.rename(group.slug, name.trim())))}
    </View>
  );
  if (!workflow.canAdmin) return <View style={card}>{lockRow}{divider}{nameForm}</View>;
  const claimed = workflow.people.filter((p) => p.claimed);
  const hasImage = isImageAvatar(workflow.avatar);
  return (
    <View style={{ gap: 14 }}>
      <View style={card}>
        {head(Settings2, k.general)}
        {nameForm}
        {divider}
        <View style={{ gap: 8 }}>
          <Txt bold>{k.currency}</Txt><Txt muted size={12}>{k.currencyHint}</Txt>
          <Pressable accessibilityRole="button" accessibilityLabel={`${k.currency}: ${group.currency || "EUR"}`} disabled={busy || locked} onPress={() => setCurOpen(true)}
            style={[input, { flexDirection: "row", alignItems: "center", justifyContent: "space-between", opacity: locked ? 0.5 : 1 }]}>
            <Text style={{ fontWeight: "800", color: c.ink }}>{group.currency || "EUR"}</Text><ChevronDown size={18} color={c.ink} />
          </Pressable>
          <CurrencyPicker visible={curOpen} selected={group.currency || "EUR"} onClose={() => setCurOpen(false)} onSelect={(currency) => { setCurOpen(false); act(() => api.groupSettings(group.slug, { currency })); }} />
        </View>
        {divider}
        <View style={{ gap: 10 }}>
          <Txt bold>{k.icon}</Txt>
          <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {hasImage && <View style={{ width: 44, height: 44, borderRadius: 14, overflow: "hidden", borderWidth: 2, borderColor: c.accent }}><Image source={{ uri: workflow.avatar }} style={{ width: 40, height: 40 }} /></View>}
            {GROUP_ICONS.map(({ value, Icon, hr, en }) => {
              const on = value === workflow.avatar;
              return (
                <Pressable key={value} accessibilityRole="radio" accessibilityLabel={t(hr, en)} aria-checked={on} accessibilityState={{ checked: on }} disabled={busy} onPress={() => act(() => api.groupSettings(group.slug, { avatar: value }))}
                  style={{ width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: on ? c.accent : "transparent", backgroundColor: on ? c.tint : c.bg }}>
                  <Icon size={22} color={on ? c.accent : c.ink} />
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Pill label={k.upload} icon={<ImagePlus size={16} color={c.accent} />} onPress={() => void run(async () => { const image = await pickAvatarDataUrl(); if (!image) return; await api.groupSettings(group.slug, { avatar: image }); await refresh(); })} />
            {hasImage && <Pill ghost label={k.removeImg} onPress={() => act(() => api.groupSettings(group.slug, { avatar: "👥" }))} />}
          </View>
        </View>
      </View>
      <View style={card}>
        {head(Lock, k.access)}
        {lockRow}
        {divider}
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><KeyRound size={15} color={c.ink} /><Txt bold>{k.newPass}</Txt></View>
          <TextInput secureTextEntry autoCapitalize="none" maxLength={80} value={password} onChangeText={setPassword} placeholder="••••••••" placeholderTextColor={c.muted} accessibilityLabel={k.newPass} style={input} />
          {saveBtn(k.rotate, password.length < 8, () => confirm(k.rotateAsk, async () => { await api.rotateInvite(group.slug, password); setPassword(""); }))}
          <Txt muted size={12}>{k.passHint}</Txt>
        </View>
      </View>
      {claimed.length > 0 && (
        <View style={card}>
          {head(UserCheck, k.members)}
          <Txt muted size={12}>{k.membersHint}</Txt>
          {claimed.map((p, i) => (
            <View key={p.id} style={{ gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Av name={p.name} src={p.avatar} i={i} size={32} />
                <View style={{ flex: 1 }}><Txt bold>{p.name}</Txt><Txt muted size={12}>{p.role === "OWNER" ? k.owner : p.role === "ADMIN" ? k.admin : k.member}</Txt></View>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, paddingLeft: 44 }}>
                {workflow.canOwn && p.role !== "OWNER" && <Pill small ghost label={p.role === "ADMIN" ? k.removeAdmin : k.makeAdmin} onPress={() => confirm(`${p.role === "ADMIN" ? k.removeAdmin : k.makeAdmin}: ${p.name}?`, () => api.role(group.slug, p.id, p.role === "ADMIN" ? "MEMBER" : "ADMIN"))} />}
                <Pill small label={k.release} onPress={() => confirm(`${k.release}: ${p.name}?`, () => api.release(group.slug, p.id))} />
              </View>
            </View>
          ))}
        </View>
      )}
      <View style={card}>
        {head(Archive, k.archiveHead)}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <Txt muted size={12} style={{ flex: 1, minWidth: 160 }}>{k.archiveHint}</Txt>
          <Pill tone={workflow.archived ? undefined : "danger"} label={workflow.archived ? k.unarchive : k.archive} onPress={() => confirm((workflow.archived ? k.unarchive : k.archive) + "?", () => api.groupSettings(group.slug, { archived: !workflow.archived }))} />
        </View>
      </View>
    </View>
  );
}
