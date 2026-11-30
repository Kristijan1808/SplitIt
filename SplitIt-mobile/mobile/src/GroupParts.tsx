import React from "react";
import { View, Pressable, Image, Modal, Platform, KeyboardAvoidingView } from "react-native";
import { ScrollView } from "./keyboard";
import { Text } from "./font";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X, Receipt, ArrowLeftRight, Users, Settings2, Trash2, Pencil, SquareCheck } from "lucide-react-native";
import { Txt, useUI } from "./ui";
import { shadow } from "./kit";
import { W, wt } from "./webStrings";
import type { ThemeColors } from "./palettes";
import type { ExpenseItem, Group, HistoryItem } from "./types";

/** Boje avatara sudionika (c1–c4 na webu). */
const isDark = (c: ThemeColors) => /^#([0-9a-f]{2})/i.test(c.bg) && parseInt(c.bg.slice(1, 3), 16) < 0x60;
export const avTone = (c: ThemeColors, i: number) => [c.tint, c.successTint, isDark(c) ? "#4A4128" : "#FBEFC8", c.peach][((i % 4) + 4) % 4];
export function Av({ name, src, i = 0, size = 44, ring = false, dim = false }: { name: string; src?: string | null; i?: number; size?: number; ring?: boolean; dim?: boolean }) {
  const { c } = useUI();
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: avTone(c, i), alignItems: "center", justifyContent: "center", overflow: "hidden", opacity: dim ? 0.35 : 1, borderWidth: ring ? 2 : 0, borderColor: c.card }}>
      {src && src.startsWith("data:image/") ? <Image source={{ uri: src }} style={{ width: size, height: size }} /> :
        <Text style={{ fontWeight: "800", fontSize: size >= 40 ? 15 : 11, color: c.ink }}>{(name || "?").trim().charAt(0).toUpperCase()}</Text>}
    </View>
  );
}
/** Okrugli gumb sa sjenom (zatvori / natrag u listovima). */
export function RoundBtn({ onPress, label, children, size = 40 }: React.PropsWithChildren<{ onPress: () => void; label: string; size?: number }>) {
  const { c } = useUI();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={({ pressed }) => [shadow, { width: size, height: size, borderRadius: size / 2, backgroundColor: c.card, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.7 : 1 }]}>{children}</Pressable>;
}
/** List preko cijelog ekrana (mobitel) ili centrirani prozor (široki ekran), kao .zSheet na webu. */
export function Sheet({ open, onClose, title, subtitle, children, footer, closeLabel }: React.PropsWithChildren<{ open: boolean; onClose: () => void; title: string; subtitle?: string; footer?: React.ReactNode; closeLabel?: string }>) {
  const { c, t } = useUI();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} animationType="slide" transparent={Platform.OS === "web"} onRequestClose={onClose} statusBarTranslucent>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.card }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={{ flex: 1, paddingTop: insets.top + 16, width: "100%", maxWidth: 640, alignSelf: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16 }}>
            <RoundBtn onPress={onClose} label={closeLabel ?? t("Zatvori", "Close")}><X size={18} color={c.ink} /></RoundBtn>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt bold size={20} style={{ lineHeight: 28 }}>{title}</Txt>
              {!!subtitle && <Txt muted bold size={14}>{subtitle}</Txt>}
            </View>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: 24 + insets.bottom }}>{children}</ScrollView>
          {footer && <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12 + insets.bottom, gap: 8 }}>{footer}</View>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
/** Mali naslov odjeljka velikim slovima (kao .zDayHead / .zLbl). */
export function DayHead({ children, first = false }: React.PropsWithChildren<{ first?: boolean }>) {
  const { c } = useUI();
  return <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 0.6, color: c.ink, marginTop: first ? 4 : 18, marginBottom: 4, marginHorizontal: 4, textTransform: "uppercase" }}>{children}</Text>;
}
/** Stavka računa s kvačicom (i +/− za komade) — kao ReceiptItem na webu. */
export function ReceiptItem({ item, people, mine, currency, disabled, onChange, last }: { item: ExpenseItem; people: { id: string; name: string }[]; mine?: string; currency: string; disabled: boolean; onChange: (v: number | boolean) => void; last?: boolean }) {
  const { c, t } = useUI();
  const units = item.splitMode === "units", qty = item.quantity || 1, shares = item.shares || [];
  const me = shares.find((p) => p.personId === mine), own = units ? me?.units || 0 : Number(!!me);
  const left = Math.max(0, qty - shares.reduce((a, p) => a + (p.units || 0), 0)), pending = units ? left > 0 : !shares.length;
  const fmt = (v: number) => v.toLocaleString("hr-HR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " " + (currency === "EUR" ? "€" : currency);
  const names = shares.map((p) => ({ id: p.personId, name: p.person?.name || people.find((x) => x.id === p.personId)?.name || "?", n: units ? p.units || 0 : 1 }));
  const perHead = names.length ? Number(item.price) / Math.max(1, names.reduce((a, p) => a + p.n, 0)) : 0;
  const only = names.length === 1 && names[0].id === mine;
  const who = !names.length ? (units && left > 0 ? wt(t, "remainingUnits") + ": " + left : wt(t, "noItemAssigned")) : only ? wt(t, "onlyYou")
    : names.length === people.length && people.length > 1 ? wt(t, "everyoneLabel") + " · " + fmt(perHead)
    : names.map((p) => (p.id === mine ? wt(t, "youShort") : p.name.split(" ")[0])).join(", ") + (names.length > 1 ? " · " + fmt(perHead) : "");
  const toggle = () => onChange(units ? (own > 0 ? 0 : 1) : !own);
  const stepBtn = (label: string, off: boolean, fn: () => void) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label} ${item.name}`} disabled={off} onPress={fn} hitSlop={4} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.tint, alignItems: "center", justifyContent: "center", opacity: off ? 0.4 : 1 }}>
      <Text style={{ color: c.accent, fontSize: 18, fontWeight: "800" }}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 2, borderBottomWidth: last ? 0 : 1, borderColor: c.line }}>
      <Pressable accessibilityRole="checkbox" accessibilityLabel={item.name} aria-checked={!!own} accessibilityState={{ checked: !!own, disabled }} disabled={disabled || (!own && units && !left)} onPress={toggle} hitSlop={8}
        style={{ width: 28, height: 28, borderRadius: 9, borderWidth: 2, borderColor: own ? c.accent : pending ? c.peachInk : c.line, backgroundColor: own ? c.accent : "transparent", alignItems: "center", justifyContent: "center", opacity: disabled ? 0.5 : 1 }}>
        {!!own && <Text style={{ color: c.onAccent, fontWeight: "800", fontSize: 14 }}>✓</Text>}
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Txt bold>{item.name}{units && <Text style={{ color: c.muted, fontSize: 13 }}> {qty} {wt(t, "pieces")}.</Text>}</Txt>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {names.length > 0 && <View style={{ flexDirection: "row" }}>{names.slice(0, 4).map((p, i) => <View key={p.id} style={{ marginLeft: i ? -6 : 0 }}><Av name={p.name} i={i} size={22} ring /></View>)}</View>}
          <Txt muted size={12} style={{ flexShrink: 1 }}>{who}</Txt>
        </View>
      </View>
      {units && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {stepBtn("−", disabled || !own, () => onChange(own - 1))}
          <Txt bold style={{ minWidth: 14, textAlign: "center" }}>{own}</Txt>
          {stepBtn("+", disabled || !left, () => onChange(own + 1))}
        </View>
      )}
      <Txt bold>{fmt(Number(item.price))}</Txt>
    </View>
  );
}

/** Povijest grupe s opisom: tko, što, na čemu i koliko — kao HistoryList na webu. */
type Audit = { actor?: { name?: string }; title?: string; total?: number; selection?: { personId?: string; itemId?: string; selected?: boolean; units?: number | null }; fromId?: string; toId?: string; amount?: number };
const parse = (v?: string | null): Audit | null => { if (!v) return null; try { const x = JSON.parse(v); return x && typeof x === "object" ? x : null; } catch { return null; } };
export function HistoryList({ group, entries }: { group: Group; entries: HistoryItem[] }) {
  const { c, t } = useUI();
  const hr = t("hr", "en") === "hr", locale = hr ? "hr-HR" : "en-GB";
  const cur = (group.currency || "EUR") === "EUR" ? "€" : group.currency || "";
  const money = (n?: number) => (typeof n === "number" && Number.isFinite(n) ? n.toFixed(2).replace(".", ",") + " " + cur : "");
  const person = (id?: string) => group.people.find((p) => p.id === id)?.name;
  const itemName = (expenseId?: string | null, itemId?: string) => group.expenses.find((e) => e.id === expenseId)?.items.find((i) => i.id === itemId)?.name;
  const when = (iso: string) => new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const dayKey = (iso: string) => { const d = new Date(iso); return d.getFullYear() + "-" + d.getMonth() + "-" + d.getDate(); };
  const dayLabel = (iso: string) => {
    const d = new Date(iso), now = new Date(), y = new Date(Date.now() - 864e5);
    const same = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    return same(d, now) ? wt(t, "today") : same(d, y) ? wt(t, "yesterday") : d.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  };
  const legacy = (m: string) => !hr ? m : m
    .replace(/^(.+) was added$/, "Dodan sudionik $1")
    .replace(/^Person changed from "(.*)" to "(.*)"$/, "Sudionik preimenovan iz „$1” u „$2”")
    .replace(/^Group "(.*)" created$/, "Grupa „$1” je stvorena")
    .replace(/^Group name changed from "(.*)" to "(.*)"$/, "Naziv grupe promijenjen iz „$1” u „$2”")
    .replace(/^Group was locked$/, "Grupa je zaključana").replace(/^Group was unlocked$/, "Grupa je otključana")
    .replace(/^(.+?) (created|updated|deleted) "/, (_x: string, a: string, v: string) => a + (v === "created" ? " je dodao/la račun \"" : v === "updated" ? " je uredio/la račun \"" : " je obrisao/la račun \""));
  const describe = (h: HistoryItem) => {
    const msg = legacy(h.message), nv = parse(h.newValue), ov = parse(h.oldValue), a = nv ?? ov, who = a?.actor?.name, title = a?.title;
    let Icon = Settings2, kind = wt(t, "histKindGroup"), headline = msg, neg = false;
    const details: string[] = [];
    const rep = (k: keyof typeof W, map: Record<string, string>) => Object.entries(map).reduce((s, [x, v]) => s.replace("{" + x + "}", v), wt(t, k));
    if (h.entity === "EXPENSE") {
      Icon = Receipt; kind = wt(t, "histKindExpense");
      if (nv?.selection) {
        Icon = SquareCheck; kind = wt(t, "histKindPick");
        const it = itemName(h.entityId, nv.selection.itemId) ?? msg.split(": ").slice(1).join(": ");
        headline = rep(nv.selection.selected === false ? "histUnpicked" : "histPicked", { name: person(nv.selection.personId) ?? who ?? "", item: it || "" });
        if (title) details.push(rep("histOnBill", { title }));
        if (nv.selection.units && nv.selection.units > 1) details.push(`${nv.selection.units} ${wt(t, "pieces")}`);
      } else if (h.action === "CREATE") {
        headline = rep("histExpenseCreated", { name: who ?? "", title: title ?? "" });
        if (nv?.total !== undefined) details.push(rep("histTotal", { amount: money(nv.total) }));
      } else if (h.action === "DELETE") {
        Icon = Trash2; neg = true;
        headline = rep("histExpenseDeleted", { name: who ?? "", title: title ?? "" });
        if (ov?.total !== undefined) details.push(rep("histTotal", { amount: money(ov.total) }));
      } else {
        Icon = Pencil;
        headline = rep("histExpenseUpdated", { name: who ?? "", title: title ?? "" });
        if (ov?.title && nv?.title && ov.title !== nv.title) details.push(rep("histRenamed", { old: ov.title, new: nv.title }));
        if (ov?.total !== undefined && nv?.total !== undefined && Math.abs(ov.total - nv.total) > 0.004) details.push(rep("histTotalChanged", { old: money(ov.total), new: money(nv.total) }));
        else if (nv?.total !== undefined) details.push(rep("histTotal", { amount: money(nv.total) }));
      }
      if (!who && !title) headline = msg;
    } else if (h.entity === "TRANSFER") {
      Icon = ArrowLeftRight; kind = wt(t, "histKindPayment");
      if (h.action === "CREATE" && nv) {
        const from = person(nv.fromId), to = person(nv.toId);
        headline = from && to ? rep("histPayment", { from, to, amount: money(nv.amount) }) : msg;
        const by = msg.split(":")[0];
        if (by && by !== msg) details.push(rep("histRecordedBy", { name: by }));
      } else { neg = true; if (ov?.amount !== undefined) details.push(rep("histTotal", { amount: money(ov.amount) })); }
    } else if (h.entity === "PERSON") { Icon = Users; kind = wt(t, "histKindPerson"); const n = person(h.entityId ?? undefined); if (n && !msg.includes(n)) details.push(n); }
    else if (h.entity === "DRAFT") { Icon = Receipt; kind = wt(t, "histKindExpense"); }
    return { Icon, kind, headline: headline.replace(/\s+/g, " ").trim() || msg, details, neg };
  };
  if (!entries.length) return <Txt muted>{wt(t, "noActivityYet")}</Txt>;
  return (
    <View>
      {entries.map((h, i) => {
        const d = describe(h), newDay = i === 0 || dayKey(entries[i - 1].createdAt) !== dayKey(h.createdAt);
        return (
          <View key={h.id}>
            {newDay && <DayHead first={i === 0}>{dayLabel(h.createdAt)}</DayHead>}
            <View style={{ flexDirection: "row", gap: 12, paddingVertical: 12, alignItems: "flex-start", borderTopWidth: newDay ? 0 : 1, borderColor: c.line }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: d.neg ? c.debtTint : c.tint, alignItems: "center", justifyContent: "center" }}><d.Icon size={18} color={d.neg ? c.debt : c.accent} /></View>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <Txt bold size={14}>{d.headline}</Txt>
                {d.details.length > 0 && <Txt size={13}>{d.details.join(" · ")}</Txt>}
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 }}>
                  <View style={{ height: 20, paddingHorizontal: 8, borderRadius: 10, backgroundColor: c.bg, justifyContent: "center" }}><Text style={{ fontSize: 11, fontWeight: "800", color: c.muted }}>{d.kind}</Text></View>
                  <Txt muted size={12}>{when(h.createdAt)}</Txt>
                </View>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}
